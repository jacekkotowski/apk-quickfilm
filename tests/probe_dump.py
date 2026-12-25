"""Temporary (work branch): which part of the emulator program died? Reads a crashpad minidump: signal, thread, and the calls on
its stack (a word that points behind a call instruction of a loaded file), with the nearest exported name of that file.
Usage: python3 tests/probe_dump.py file.dmp"""
import bisect, os, struct, subprocess, sys

d = open(sys.argv[1], "rb").read()
u32 = lambda o: struct.unpack_from("<I", d, o)[0]
u64 = lambda o: struct.unpack_from("<Q", d, o)[0]
assert d[:4] == b"MDMP"
streams = {}
for i in range(u32(8)):
    o = u32(12) + 12 * i; streams[u32(o)] = (u32(o + 8), u32(o + 4))
text = lambda rva: d[rva + 4:rva + 4 + u32(rva)].decode("utf-16-le", "replace")
mods = []
o = streams[4][0]
for i in range(u32(o)):
    m = o + 4 + 108 * i; mods.append((u64(m), u32(m + 8), text(u32(m + 20))))
mods.sort(); bases = [m[0] for m in mods]
names = {}
if 24 in streams:
    o = streams[24][0]
    for i in range(u32(o)): names[u32(o + 4 + 12 * i)] = text(u64(o + 8 + 12 * i))
threads = {}
o = streams[3][0]
for i in range(u32(o)):
    t = o + 4 + 48 * i; threads[u32(t)] = (u64(t + 24), u32(t + 32), u32(t + 36), u32(t + 44))


def module(a):
    i = bisect.bisect(bases, a) - 1
    return mods[i] if i >= 0 and a < mods[i][0] + mods[i][1] else None


files, syms = {}, {}


def segments(path):
    if path not in files:
        files[path] = (b"", [])
        if os.path.isfile(path):
            b = open(path, "rb").read()
            if b[:4] == b"\x7fELF":
                ph, n, sz = struct.unpack_from("<Q", b, 32)[0], struct.unpack_from("<H", b, 56)[0], struct.unpack_from("<H", b, 54)[0]
                seg = [struct.unpack_from("<IIQQQQQQ", b, ph + sz * i) for i in range(n)]
                files[path] = (b, [(s[3], s[2], s[5], s[1]) for s in seg if s[0] == 1])   # vaddr, offset, filesz, flags
    return files[path]


def is_return(m, a):
    """The bytes before this address are a call instruction (or the file cannot be read: then unknown, True)."""
    b, seg = segments(m[2])
    if not b: return None
    v = a - m[0]
    for va, off, size, fl in seg:
        if fl & 1 and va <= v < va + size:
            p = b[off + v - va - 7:off + v - va]
            return p[2] == 0xE8 or any(len(p) >= k and p[7 - k] == 0xFF and (p[8 - k] >> 3) & 7 == 2 for k in (2, 3, 4, 6, 7)) or (p[4] == 0x41 and p[5] == 0xFF)
    return False


def name(m, a):
    if m[2] not in syms:
        r = subprocess.run(["nm", "-DC", "--defined-only", m[2]], capture_output=True, text=True).stdout.split("\n") if os.path.isfile(m[2]) else []
        syms[m[2]] = sorted((int(l[:16], 16), l[19:]) for l in r if len(l) > 19 and l[17] in "TtWwiV")
    s = syms[m[2]]; v = a - m[0]; i = bisect.bisect(s, (v, "\xff")) - 1
    return "%s + %d" % (s[i][1][:110], v - s[i][0]) if i >= 0 else "?"


def where(a):
    m = module(a)
    return "%#x in no loaded file" % a if not m else "%s +%#x  %s" % (os.path.basename(m[2]), a - m[0], name(m, a))


e = streams[6][0]; tid = u32(e); code, flags, addr = u32(e + 8), u32(e + 12), u64(e + 24); ctx = u32(e + 8 + 152 + 4)
print("signal %d code %d address %#x, thread %d \"%s\" of %d" % (code, flags, addr, tid, names.get(tid, "?"), len(threads)))
regs = "rax rcx rdx rbx rsp rbp rsi rdi r8 r9 r10 r11 r12 r13 r14 r15 rip".split()
r = {n: u64(ctx + 120 + 8 * i) for i, n in enumerate(regs)}
print("registers " + " ".join("%s=%x" % (n, r[n]) for n in regs))
print("at    " + where(r["rip"]))
start, size, rva = threads[tid][:3]; o = max(0, r["rsp"] - start) & ~7; n = 0
while o + 8 <= size and n < 45:
    a = u64(rva + o); m = module(a); o += 8
    if m and is_return(m, a) is not False: n += 1; print("called from %s" % where(a))
print("threads: " + ", ".join(sorted(set(names.values())))[:1500])
