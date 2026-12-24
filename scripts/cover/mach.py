import sys, importlib, time
from gem import *
name, final = sys.argv[1], 'final' in sys.argv
t = time.time(); m = importlib.import_module(name); arg = m.bau() or {}
bild(name, final, **arg); print(name, round(time.time() - t), 's')
