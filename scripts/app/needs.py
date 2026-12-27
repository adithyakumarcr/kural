"""needs.py <folder>: the newest glibc and libstdc++ the compiled files in it ask for, as Debian writes it in Depends.
   A package built on a new Ubuntu runs on no older one; read from the files, it says so itself and apt refuses it there."""
import os, re, sys
WANT = re.compile(rb"\0(GLIBC|GLIBCXX)_(\d+(?:\.\d+)+)(?=\0)")
# libstdc++ counts its symbols, Debian the gcc it came with
GCC = {(3, 4, 22): "6", (3, 4, 24): "7", (3, 4, 25): "8", (3, 4, 26): "9", (3, 4, 28): "9.3", (3, 4, 29): "11", (3, 4, 30): "12", (3, 4, 31): "13.1", (3, 4, 32): "13.2", (3, 4, 33): "14"}
# VS Code works without it, and it asks for more than the rest in every version so far (1.3's package too): it doesn't decide
LEAVE = {"os_proxy_resolver.node"}
def needs(folder):
    top = {}
    for d, dirs, files in os.walk(folder):
        for n in files:
            p = os.path.join(d, n)
            if n in LEAVE or os.path.islink(p): continue
            with open(p, "rb") as f:
                if f.read(4) != b"\x7fELF": continue
                data = b"\0" + f.read()
            for lib, v in WANT.findall(data):
                v = tuple(int(x) for x in v.split(b"."))
                if v > top.get(lib, ((0,), ""))[0]: top[lib] = (v, os.path.relpath(p, folder))
    return top
if __name__ == "__main__":
    top = needs(sys.argv[1]); c, cxx = top.get(b"GLIBC", ((2, 29), "")), top.get(b"GLIBCXX", ((3, 4, 21), ""))
    if cxx[0] > max(GCC): sys.exit(f"needs.py: {cxx[1]} asks for GLIBCXX_{'.'.join(map(str, cxx[0]))}, newer than the list here: add it")
    gcc = next((GCC[k] for k in sorted(GCC) if k >= cxx[0]), "5.2") if cxx[0] > (3, 4, 21) else "5.2"
    print(f"libc6 (>= {'.'.join(map(str, max(c[0], (2, 29))))}), libstdc++6 (>= {gcc})")
    print(f"needs: glibc {'.'.join(map(str, c[0]))} ({c[1]}), GLIBCXX {'.'.join(map(str, cxx[0]))} ({cxx[1]})", file=sys.stderr)
