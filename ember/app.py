# Ember Studio as a desktop program (EmberStudio.exe): the local server (server.py) on a free port and a native
# window (pywebview, Microsoft Edge WebView2) showing the editor. File dialogs use the window's own dialogs.
#   EmberStudio.exe                     the editor
#   EmberStudio.exe --run-script x.py   run a Python script with the bundled Python (custom build steps of a project)
import os, re, sys, threading, socket, shutil, runpy

HERE = os.path.dirname(os.path.abspath(__file__))
BUNDLE = getattr(sys, '_MEIPASS', None) or os.path.dirname(HERE)
sys.path.insert(0, os.path.join(BUNDLE, 'ember')); sys.path.insert(0, HERE)


def run_script(path, args):
    """a project's custom build step (python script) inside the EXE: the bundled Python runs it. Output is UTF-8
    (like python -X utf8), and an error ends the process with code 1 instead of showing a window that waits."""
    import traceback
    for s in (sys.stdout, sys.stderr):
        if s is not None and hasattr(s, 'reconfigure'): s.reconfigure(encoding='utf-8', errors='replace')
    sys.argv = [path] + args
    sys.path.insert(0, os.path.dirname(os.path.abspath(path)))
    os.chdir(os.path.dirname(os.path.abspath(path)))
    try:
        runpy.run_path(path, run_name='__main__')
    except SystemExit as e:
        os._exit(e.code if isinstance(e.code, int) else (0 if e.code is None else 1))
    except BaseException:
        if sys.stderr: traceback.print_exc(); sys.stderr.flush()
        os._exit(1)
    if sys.stdout: sys.stdout.flush()
    os._exit(0)


def install_mgba():
    """the bundled mGBA is copied to %LOCALAPPDATA%\\EmberStudio\\mgba once (it cannot run scripts from the
    unpacked bundle under %TEMP%, and copying it every start would be slow)"""
    src = os.path.join(BUNDLE, 'mgba')
    if not os.path.isdir(src): return
    dst = os.path.join(os.environ.get('LOCALAPPDATA', os.path.expanduser('~')), 'EmberStudio', 'mgba')
    stamp = os.path.join(src, 'VERSION.txt')
    have = os.path.join(dst, 'VERSION.txt')
    if os.path.isdir(dst) and os.path.isfile(have) and open(have).read() == (open(stamp).read() if os.path.isfile(stamp) else ''): return
    shutil.rmtree(dst, ignore_errors=True)
    shutil.copytree(src, dst)


PORT = 47821                     # always the same, so the page keeps its browser storage (language, autosave) between runs


def free_port():
    for p in (PORT, 0):
        s = socket.socket()
        try: s.bind(('127.0.0.1', p)); return s.getsockname()[1]
        except OSError: continue
        finally: s.close()


_icons = {}                                       # the window's own icons, to put back when the game closes


def window_icon(png):
    """the window (and its taskbar button) shows this PNG; b'' puts the program's own icon back. Win32 through ctypes:
    the PNG goes into a one-image .ico file, loaded at the big and small icon sizes and sent with WM_SETICON."""
    import ctypes, tempfile, struct
    from ctypes import wintypes
    u = ctypes.windll.user32
    u.SendMessageW.restype = ctypes.c_void_p; u.SendMessageW.argtypes = [wintypes.HWND, wintypes.UINT, ctypes.c_void_p, ctypes.c_void_p]
    u.LoadImageW.restype = ctypes.c_void_p; u.LoadImageW.argtypes = [ctypes.c_void_p, wintypes.LPCWSTR, wintypes.UINT, ctypes.c_int, ctypes.c_int, wintypes.UINT]
    found = []
    def each(hwnd, _):
        pid = wintypes.DWORD(); u.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        if pid.value == os.getpid() and u.IsWindowVisible(hwnd):
            buf = ctypes.create_unicode_buffer(200); u.GetWindowTextW(hwnd, buf, 200)
            if buf.value.startswith('Ember Studio'): found.append(hwnd)
        return True
    u.EnumWindows(ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)(each), 0)
    WM_SETICON, WM_GETICON = 0x80, 0x7F
    for hwnd in found:
        if hwnd not in _icons: _icons[hwnd] = (u.SendMessageW(hwnd, WM_GETICON, 1, 0), u.SendMessageW(hwnd, WM_GETICON, 0, 0))
        if not png:
            big, small = _icons[hwnd]
        else:
            path = os.path.join(tempfile.gettempdir(), 'ember_window_icon.ico')
            with open(path, 'wb') as f:                    # ICONDIR + one ICONDIRENTRY (0 = 256 or "from the PNG") + the PNG
                f.write(struct.pack('<HHH', 0, 1, 1) + struct.pack('<BBBBHHII', 0, 0, 0, 0, 1, 32, len(png), 22) + png)
            big = u.LoadImageW(None, path, 1, u.GetSystemMetrics(11), u.GetSystemMetrics(12), 0x10)    # SM_CXICON, LR_LOADFROMFILE
            small = u.LoadImageW(None, path, 1, u.GetSystemMetrics(49), u.GetSystemMetrics(50), 0x10)  # SM_CXSMICON
            if not big: continue
        u.SendMessageW(hwnd, WM_SETICON, 1, big); u.SendMessageW(hwnd, WM_SETICON, 0, small)


def main():
    if len(sys.argv) > 2 and sys.argv[1] == '--run-script':
        run_script(sys.argv[2], sys.argv[3:]); return
    import webview
    import server
    threading.Thread(target=install_mgba, daemon=True).start()
    port = free_port()
    ready = threading.Event()
    threading.Thread(target=server.serve, args=(port, lambda srv: ready.set()), daemon=True).start()
    ready.wait(10)
    # Ember Studio DS: the same program, opening ds.html (EmberStudio-DS-<version>.exe, or --ds)
    ds = '--ds' in sys.argv or bool(re.search(r'(^|[-_ ])DS([-_ .]|$)', os.path.basename(sys.executable), re.I))
    url = 'http://127.0.0.1:%d/%s' % (port, 'ds.html' if ds else 'index.html')
    if '--selftest' in sys.argv:                  # EmberStudio.exe --selftest result.json [--rom game.gba]: checks the window itself
        import urllib.parse
        i = sys.argv.index('--selftest'); q = {'selftest': sys.argv[i + 1]}
        if '--rom' in sys.argv: q['rom'] = sys.argv[sys.argv.index('--rom') + 1]
        url += '?' + urllib.parse.urlencode(q)
    win = webview.create_window('Ember Studio DS' if ds else 'Ember Studio', url, width=1440, height=900, min_size=(1000, 650), text_select=True)

    def dialog(a):
        kind = a.get('kind')
        types = tuple('%s (%s)' % (f[0], ';'.join(f[1])) for f in a.get('filters', [])) + ('All files (*.*)',)
        if kind == 'folder': r = win.create_file_dialog(webview.FOLDER_DIALOG, directory=a.get('initial') or '')
        elif kind == 'save': r = win.create_file_dialog(webview.SAVE_DIALOG, directory=a.get('initial') or '', save_filename=a.get('name') or '', file_types=types)
        else: r = win.create_file_dialog(webview.OPEN_DIALOG, directory=a.get('initial') or '', file_types=types)
        if not r: return ''
        return r[0] if isinstance(r, (list, tuple)) else r
    server.dialog_hook = dialog
    server.icon_hook = window_icon
    webview.start(private_mode=False, storage_path=os.path.join(os.environ.get('LOCALAPPDATA', os.path.expanduser('~')), 'EmberStudio', 'webview'))


if __name__ == '__main__':
    main()
