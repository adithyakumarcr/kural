// The last barrier in front of a machine: the connection itself (fifth test, 5D1). Reading a command can never cover every way to start a program,
// so every program that a chat's Claude starts has this in it (LD_PRELOAD, set in guard.js and nowhere else). connect(), sendto() and their kin, and
// opening a serial port, look at the REAL address. This computer and public addresses go on at once. For an address of a private network the program
// waits while Kural asks him (barrier.js); without his yes the call fails with EACCES. No answer is a no.
//
// It can't work in static programs, Go, musl, setuid ones (sudo) and containers. execve() looks for those and tells Kural before one starts.
// What it doesn't see at all: a program that asks the kernel itself (syscall(42, …), io_uring) instead of calling connect(). Nobody writes that by accident.
// Rules for this file: no malloc, no stdio, no locks (it runs after fork, in signal handlers and in any thread), errno as the real call leaves it.
// Built by barrier.sh. Test: KURAL_BARRIER_TEST=1 makes 127.0.0.66 a machine and any file called ttyUSB… a device. That only ever holds more.
#define _GNU_SOURCE
#include <alloca.h>
#include <arpa/inet.h>
#include <dlfcn.h>
#include <elf.h>
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <net/if.h>
#include <netinet/in.h>
#include <poll.h>
#include <signal.h>
#include <spawn.h>
#include <stdarg.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/sysmacros.h>
#include <sys/un.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>
#include <wordexp.h>
extern char **environ;
#define OUT __attribute__((visibility("default")))
#define WAIT 900000      /* ms: the longest a program waits for his answer */

typedef int (*connect_f)(int, const struct sockaddr *, socklen_t);
static connect_f r_connect; static int (*r_bind)(int, const struct sockaddr *, socklen_t);
static ssize_t (*r_sendto)(int, const void *, size_t, int, const struct sockaddr *, socklen_t), (*r_sendmsg)(int, const struct msghdr *, int);
static int (*r_sendmmsg)(int, struct mmsghdr *, unsigned, int), (*r_open)(const char *, int, ...), (*r_open64)(const char *, int, ...), (*r_openat)(int, const char *, int, ...), (*r_openat64)(int, const char *, int, ...);
static FILE *(*r_fopen)(const char *, const char *), *(*r_fopen64)(const char *, const char *);
static int (*r_execve)(const char *, char *const[], char *const[]), (*r_execvpe)(const char *, char *const[], char *const[]), (*r_fexecve)(int, char *const[], char *const[]);
static int (*r_spawn)(pid_t *, const char *, const posix_spawn_file_actions_t *, const posix_spawnattr_t *, char *const[], char *const[]), (*r_spawnp)(pid_t *, const char *, const posix_spawn_file_actions_t *, const posix_spawnattr_t *, char *const[], char *const[]);
static FILE *(*r_popen)(const char *, const char *), *(*r_freopen)(const char *, const char *, FILE *), *(*r_freopen64)(const char *, const char *, FILE *);
static int (*r_creat)(const char *, mode_t), (*r_creat64)(const char *, mode_t), (*r_wordexp)(const char *, wordexp_t *, int), (*r_execveat)(int, const char *, char *const[], char *const[], int); static void *(*r_dlsym)(void *, const char *);
static char self[PATH_MAX], bin[PATH_MAX], sock[108], chat[128], cmd[128]; static int quiet, testing, ready; static struct stat err0; static int had_err;
static uint64_t yes[64], told[64]; static unsigned yes_n, told_n;

static const char *value(char *const *env, const char *k) { size_t n = strlen(k); if (env) for (; *env; env++) if (!strncmp(*env, k, n) && (*env)[n] == '=') return *env + n + 1; return NULL; }
static void take(char *to, size_t n, const char *v) { size_t l = v ? strlen(v) : 0; if (l >= n) l = 0; memcpy(to, v ? v : "", l); to[l] = 0; }
#define FIND(f, n) do { if (!f) *(void **)&f = r_dlsym(RTLD_NEXT, n); } while (0)
static void find(void) {
  static const char *const v[] = { "GLIBC_2.34", "GLIBC_2.2.5", "GLIBC_2.17", "GLIBC_2.0" }; for (int i = 0; !r_dlsym && i < 4; i++) *(void **)&r_dlsym = dlvsym(RTLD_NEXT, "dlsym", v[i]);
  if (!r_dlsym) return; FIND(r_popen, "popen"); FIND(r_wordexp, "wordexp"); FIND(r_creat, "creat"); FIND(r_creat64, "creat64"); FIND(r_freopen, "freopen"); FIND(r_freopen64, "freopen64"); FIND(r_execveat, "execveat");
  FIND(r_connect, "connect"); FIND(r_bind, "bind"); FIND(r_sendto, "sendto"); FIND(r_sendmsg, "sendmsg"); FIND(r_sendmmsg, "sendmmsg"); FIND(r_open, "open"); FIND(r_open64, "open64"); FIND(r_openat, "openat"); FIND(r_openat64, "openat64");
  FIND(r_fopen, "fopen"); FIND(r_fopen64, "fopen64"); FIND(r_execve, "execve"); FIND(r_execvpe, "execvpe"); FIND(r_fexecve, "fexecve"); FIND(r_spawn, "posix_spawn"); FIND(r_spawnp, "posix_spawnp");
}
static void start(char **env) {
  if (ready) return; int e = errno; find(); Dl_info d; if (dladdr((void *)&find, &d) && d.dli_fname && d.dli_fname[0] == '/') take(self, sizeof self, d.dli_fname);
  take(sock, sizeof sock, value(env, "KURAL_BARRIER")); take(chat, sizeof chat, value(env, "KURAL_GUARD")); take(bin, sizeof bin, value(env, "KURAL_BARRIER_BIN")); take(cmd, sizeof cmd, value(env, "KURAL_CMD")); const char *t = value(env, "KURAL_BARRIER_TEST"); testing = t && *t == '1'; had_err = !fstat(2, &err0);
  // Claude Code itself is the one program that Kural's own process started: its connections (his company's proxy) are not a command's.
  const char *up = value(env, "KURAL_BARRIER_UP"); if (up && *up) { long n = 0; for (; *up >= '0' && *up <= '9' && n < 1L << 40; up++) n = n * 10 + *up - '0'; quiet = !*up && n > 1 && n == (long)getppid(); }
  ready = 1; const char *h = value(env, "KURAL_BARRIER_HELLO"); if (h && *h) { ssize_t x = write(1, "kural barrier 1\n", 16); (void)x; } errno = e;
}
__attribute__((constructor)) static void init(int argc, char **argv, char **env) { (void)argc; (void)argv; start(env); }
static inline void on(void) { if (__builtin_expect(!ready, 0)) start(environ); }      /* another library's constructor came first */

// ---- asking
struct text { char *s; size_t n, max; };
static void put(struct text *t, const char *s) { while (*s && t->n + 1 < t->max) t->s[t->n++] = *s++; t->s[t->n] = 0; }
static void num(struct text *t, unsigned long v) { char b[24]; int i = 23; b[i] = 0; do b[--i] = '0' + v % 10; while (v /= 10); put(t, b + i); }
/** A JSON string. What isn't plain becomes \u00xx, byte by byte (barrier.js puts UTF-8 together again). */
static void str(struct text *t, const char *s) {
  put(t, "\""); for (; *s && t->n + 16 < t->max; s++) { unsigned char c = *s; if (c < 32 || c > 126 || c == '"' || c == '\\') { char b[7] = { '\\', 'u', '0', '0', "0123456789abcdef"[c >> 4], "0123456789abcdef"[c & 15], 0 }; put(t, b); } else { char b[2] = { c, 0 }; put(t, b); } } put(t, "\"");
}
/** 1: it may go on. Waits for his answer; signals don't end the waiting, but whatever ends the program does. */
static int ask(const char *op, const char *what, unsigned port, const char *proto, char *const *argv) {
  if (!sock[0] || !r_connect) return 0; char b[8192]; struct text t = { b, 0, sizeof b - 8 }; put(&t, "{\"net\":"); str(&t, op); put(&t, ",\"what\":"); str(&t, what); put(&t, ",\"port\":"); num(&t, port); put(&t, ",\"proto\":"); str(&t, proto); put(&t, ",\"pid\":"); num(&t, getpid()); put(&t, ",\"chat\":"); str(&t, chat); put(&t, ",\"cmd\":"); str(&t, cmd);
  if (argv) { put(&t, ",\"argv\":["); for (int i = 0; argv[i] && i < 200 && t.n < 6000; i++) { if (i) put(&t, ","); str(&t, argv[i]); } put(&t, "]"); } t.max = sizeof b; put(&t, "}\n");
  int f = socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0); if (f < 0) return 0; struct sockaddr_un a = { .sun_family = AF_UNIX }; strcpy(a.sun_path, sock); int ok = 0;
  while (r_connect(f, (struct sockaddr *)&a, sizeof a)) if (errno != EINTR) goto end;
  for (size_t at = 0; at < t.n;) { ssize_t n = send(f, b + at, t.n - at, MSG_NOSIGNAL); if (n < 0 && errno == EINTR) continue; if (n <= 0) goto end; at += n; }
  struct timespec t0, t1; clock_gettime(CLOCK_MONOTONIC, &t0); for (;;) {
    clock_gettime(CLOCK_MONOTONIC, &t1); long left = WAIT - ((t1.tv_sec - t0.tv_sec) * 1000 + (t1.tv_nsec - t0.tv_nsec) / 1000000); if (left <= 0) break; struct pollfd p = { f, POLLIN, 0 }; int n = poll(&p, 1, (int)left); if (n < 0 && errno == EINTR) continue; if (n <= 0) break;
    char c = 0; ssize_t r = recv(f, &c, 1, 0); if (r < 0 && errno == EINTR) continue; ok = r == 1 && c == '1'; break;
  }
end: close(f); return ok;
}
static uint64_t mark(const char *op, const char *s, unsigned port) { uint64_t h = 1469598103934665603ULL; for (; *op; op++) h = (h ^ (unsigned char)*op) * 1099511628211ULL; for (; *s; s++) h = (h ^ (unsigned char)*s) * 1099511628211ULL; h = (h ^ port) * 1099511628211ULL; return h ? h : 1; }
static int has(uint64_t *l, uint64_t h) { for (int i = 0; i < 64; i++) if (__atomic_load_n(&l[i], __ATOMIC_RELAXED) == h) return 1; return 0; }
static void keep(uint64_t *l, unsigned *n, uint64_t h) { __atomic_store_n(&l[__atomic_fetch_add(n, 1, __ATOMIC_RELAXED) & 63], h, __ATOMIC_RELAXED); }
/** One plain sentence, once for each address, and only where the program's own error output still is. */
static void say(const char *what, unsigned port, uint64_t h) {
  struct stat s; if (has(told, h) || !had_err || fstat(2, &s) || s.st_dev != err0.st_dev || s.st_ino != err0.st_ino) return; keep(told, &told_n, h);
  char b[400]; struct text t = { b, 0, sizeof b }; if (port == 1u << 20) { put(&t, "Kural did not start "); port = 0; } else put(&t, "Kural sent nothing to "); put(&t, what); if (port) { put(&t, ", port "); num(&t, port); } put(&t, ": the user has not said yes to it. Don't try another way.\n"); ssize_t x = write(2, b, t.n); (void)x;
}
static int may(const char *op, const char *what, unsigned port, const char *proto) {
  // A yes is remembered here for two seconds, so that a stream isn't slow; then Kural is asked again, and it knows how long that yes lasts (chat.js, reach()).
  static time_t since; struct timespec now; clock_gettime(CLOCK_MONOTONIC, &now); if (now.tv_sec - since >= 2) { memset(yes, 0, sizeof yes); yes_n = 0; since = now.tv_sec; }
  int e = errno; uint64_t h = mark(proto, what, port); if (has(yes, h)) return 1; int ok = ask(op, what, port, proto, NULL); if (ok) keep(yes, &yes_n, h); else say(what, port, h); errno = ok ? e : EACCES; return ok;
}

// ---- addresses
static int held4(uint32_t a) {
  unsigned x = a >> 24, y = a >> 16 & 255; if (testing && a == 0x7f000042) return 1; if (x == 127 || !a) return 0;
  return x == 10 || !x || (x == 172 && y >= 16 && y < 32) || (x == 192 && y == 168) || (x == 100 && y >= 64 && y < 128) || (x == 169 && y == 254) || (x == 198 && (y == 18 || y == 19)) || x >= 224;
}
static int held6(const struct in6_addr *p, uint32_t *v4) {
  const uint8_t *b = p->s6_addr; static const uint8_t nat[12] = { 0, 0x64, 0xff, 0x9b }; *v4 = 0;
  if (IN6_IS_ADDR_V4MAPPED(p) || !memcmp(b, nat, 12)) { *v4 = (uint32_t)b[12] << 24 | b[13] << 16 | b[14] << 8 | b[15]; return held4(*v4); }
  return (b[0] & 0xfe) == 0xfc || (b[0] == 0xfe && (b[1] & 0x80)) || b[0] == 0xff;
}
/** May a packet or a connection go there? f: the socket. */
static int go(int f, const struct sockaddr *a, socklen_t l) {
  if (!a || l < (socklen_t)sizeof(sa_family_t) || quiet) return 1; char s[INET6_ADDRSTRLEN + 8]; unsigned port; uint32_t v4;
  if (a->sa_family == AF_INET && l >= (socklen_t)sizeof(struct sockaddr_in)) { const struct sockaddr_in *i = (const void *)a; v4 = ntohl(i->sin_addr.s_addr); if (!held4(v4)) return 1; port = ntohs(i->sin_port); }
  else if (a->sa_family == AF_INET6 && l >= 24) { const struct sockaddr_in6 *i = (const void *)a; if (!held6(&i->sin6_addr, &v4)) return 1; port = ntohs(i->sin6_port); if (!v4) inet_ntop(AF_INET6, &i->sin6_addr, s, sizeof s); }
  else if (a->sa_family == AF_UNIX) {      // the engine of docker and podman: what it starts can't be seen, whoever asks for it
    const struct sockaddr_un *u = (const void *)a; char p[sizeof u->sun_path + 1]; size_t n = l - offsetof(struct sockaddr_un, sun_path); if (l <= offsetof(struct sockaddr_un, sun_path) || n > sizeof u->sun_path) return 1; memcpy(p, u->sun_path, n); p[n] = 0; const char *b = strrchr(p, '/'); b = b ? b + 1 : p;
    return strcmp(b, "docker.sock") && strcmp(b, "podman.sock") && strcmp(b, "containerd.sock") && strcmp(b, "docker.raw.sock") ? 1 : may("engine", p, 0, "docker"); }
  else if (a->sa_family == AF_BLUETOOTH) return may("connect", "a Bluetooth device", 0, "bluetooth"); else if (a->sa_family == AF_PACKET) return may("connect", "the network card", 0, "raw"); else return 1;
  if (v4) { struct in_addr x = { htonl(v4) }; inet_ntop(AF_INET, &x, s, sizeof s); } int type = 0, e = errno; socklen_t n = sizeof type; if (getsockopt(f, SOL_SOCKET, SO_TYPE, &type, &n)) type = 0; errno = e;
  // "Which address do I have?": a UDP socket is connected to nowhere, and nothing is ever sent (Python's usual trick, Flask at its start)
  if (type == SOCK_DGRAM && (port <= 1 || (v4 == 0x0afd9bdb && port == 58162))) return 1;
  return may("connect", s, port, type == SOCK_DGRAM ? "udp" : type == SOCK_RAW ? "raw" : "tcp");
}
OUT int connect(int f, const struct sockaddr *a, socklen_t l) { on(); return go(f, a, l) ? r_connect(f, a, l) : -1; }
OUT ssize_t sendto(int f, const void *b, size_t n, int fl, const struct sockaddr *a, socklen_t l) { on(); return !a || go(f, a, l) ? r_sendto(f, b, n, fl, a, l) : -1; }
OUT ssize_t sendmsg(int f, const struct msghdr *m, int fl) { on(); return !m || !m->msg_name || go(f, m->msg_name, m->msg_namelen) ? r_sendmsg(f, m, fl) : -1; }
OUT int sendmmsg(int f, struct mmsghdr *m, unsigned n, int fl) {
  on(); for (unsigned i = 0; m && i < n; i++) if (m[i].msg_hdr.msg_name && !go(f, m[i].msg_hdr.msg_name, m[i].msg_hdr.msg_namelen)) return i ? r_sendmmsg(f, m, i, fl) : -1; return r_sendmmsg(f, m, n, fl);
}
/** A CAN bus: a program must bind its socket to one before it can send. vcan is a stand-in inside this computer. */
OUT int bind(int f, const struct sockaddr *a, socklen_t l) {
  on(); if (a && l >= 8 && a->sa_family == AF_CAN && !quiet) { struct ifreq r; memset(&r, 0, sizeof r); memcpy(&r.ifr_ifindex, (const char *)a + 4, 4); int e = errno; if (!r.ifr_ifindex || ioctl(f, SIOCGIFNAME, &r)) strcpy(r.ifr_name, "can"); errno = e; if (strncmp(r.ifr_name, "vcan", 4) && !may("connect", r.ifr_name, 0, "can")) return -1; }
  return r_bind(f, a, l);
}

// ---- devices
static int device(const char *p) {
  if (!p || quiet) return 0; if (testing) { const char *b = strrchr(p, '/'); if (!strncmp(b ? b + 1 : p, "ttyUSB", 6)) return 1; } if (strncmp(p, "/dev/", 5)) return 0; p += 5;
  static const char *const no[] = { "null", "zero", "tty", "urandom", "random", "full", NULL }, *const yesses[] = { "ttyUSB", "ttyACM", "ttyS", "ttyAMA", "ttyTHS", "ttyO", "ttymxc", "rfcomm", "serial/", "serial0", "serial1", "i2c-", "spidev", "gpiochip", NULL };
  for (int i = 0; no[i]; i++) if (!strcmp(p, no[i])) return 0; for (int i = 0; yesses[i]; i++) if (!strncmp(p, yesses[i], strlen(yesses[i]))) return 1; if (!strncmp(p, "pts/", 4) || !strncmp(p, "shm/", 4) || !strncmp(p, "fd/", 3)) return 0;
  struct stat s; int e = errno, d = !stat(p - 5, &s) && S_ISCHR(s.st_mode) && (major(s.st_rdev) == 188 || major(s.st_rdev) == 166 || (major(s.st_rdev) == 4 && minor(s.st_rdev) >= 64)); errno = e; return d;      /* a name that udev gave it: /dev/robot */
}
static int use(const char *p) { return !device(p) || may("open", p, 0, "device"); }
/** A link from somewhere else to a device is seen only when it is open. */
static int seen(int f, const char *p) {
  struct stat s; if (f < 0 || quiet) return f; int e = errno; if (fstat(f, &s) || !S_ISCHR(s.st_mode) || !(major(s.st_rdev) == 188 || major(s.st_rdev) == 166 || (major(s.st_rdev) == 4 && minor(s.st_rdev) >= 64)) || may("open", p, 0, "device")) { errno = e; return f; } close(f); errno = EACCES; return -1;
}
#define MODE mode_t m = 0; if (fl & O_CREAT || (fl & O_TMPFILE) == O_TMPFILE) { va_list v; va_start(v, fl); m = va_arg(v, mode_t); va_end(v); }
#define SEEN(x) (p && !strncmp(p, "/dev/", 5) ? (x) : seen(x, p))
OUT int open(const char *p, int fl, ...) { MODE on(); return use(p) ? SEEN(r_open(p, fl, m)) : -1; }
OUT int open64(const char *p, int fl, ...) { MODE on(); return use(p) ? SEEN(r_open64(p, fl, m)) : -1; }
OUT int openat(int d, const char *p, int fl, ...) { MODE on(); return use(p) ? SEEN(r_openat(d, p, fl, m)) : -1; }
OUT int openat64(int d, const char *p, int fl, ...) { MODE on(); return use(p) ? SEEN(r_openat64(d, p, fl, m)) : -1; }
OUT int __open_2(const char *p, int fl) { on(); return use(p) ? SEEN(r_open(p, fl)) : -1; }
OUT int __open64_2(const char *p, int fl) { on(); return use(p) ? SEEN(r_open64(p, fl)) : -1; }
OUT int __openat_2(int d, const char *p, int fl) { on(); return use(p) ? SEEN(r_openat(d, p, fl)) : -1; }
OUT int __openat64_2(int d, const char *p, int fl) { on(); return use(p) ? SEEN(r_openat64(d, p, fl)) : -1; }
OUT int creat(const char *p, mode_t m) { on(); return use(p) ? SEEN(r_creat(p, m)) : -1; }
OUT int creat64(const char *p, mode_t m) { on(); return use(p) ? SEEN(r_creat64(p, m)) : -1; }
OUT FILE *freopen(const char *p, const char *m, FILE *f) { on(); if (use(p)) return r_freopen(p, m, f); if (f) fclose(f); errno = EACCES; return NULL; }
OUT FILE *freopen64(const char *p, const char *m, FILE *f) { on(); if (use(p)) return r_freopen64(p, m, f); if (f) fclose(f); errno = EACCES; return NULL; }
OUT FILE *fopen(const char *p, const char *m) { on(); return use(p) ? r_fopen(p, m) : NULL; }
OUT FILE *fopen64(const char *p, const char *m) { on(); return use(p) ? r_fopen64(p, m) : NULL; }

// ---- the next program: it gets this file too, whatever became of the environment (env -i), and one that can't have it is told to Kural
/** 0: a program that takes this file. 1: static or Go. 2: of another kind (musl, 32 bit): the file would break it. 3: runs as somebody else (sudo). */
static int kind(const char *p) {
  int f = r_open(p, O_RDONLY | O_CLOEXEC); struct stat s; if (f < 0) return !stat(p, &s) && s.st_mode & S_ISUID ? 3 : 0; int k = 0; Elf64_Ehdr h; if (!fstat(f, &s) && S_ISREG(s.st_mode) && s.st_mode & S_ISUID) { k = 3; goto end; }
  if (read(f, &h, sizeof h) != (ssize_t)sizeof h || memcmp(h.e_ident, ELFMAG, SELFMAG)) goto end; if (h.e_ident[EI_CLASS] != ELFCLASS64 || h.e_phentsize != sizeof(Elf64_Phdr)) { k = 2; goto end; }
  k = 1; int golang = 0; for (int i = 0; i < h.e_phnum && i < 32; i++) {
    Elf64_Phdr q; if (pread(f, &q, sizeof q, h.e_phoff + i * sizeof q) != (ssize_t)sizeof q) break; char b[256]; ssize_t n;
    if (q.p_type == PT_INTERP && (n = pread(f, b, q.p_filesz < 255 ? q.p_filesz : 255, q.p_offset)) > 0) { b[n] = 0; k = strstr(b, "/ld-linux") ? 0 : 2; } if (q.p_type == PT_NOTE && (n = pread(f, b, q.p_filesz < 255 ? q.p_filesz : 255, q.p_offset)) > 16 && memmem(b, n, "Go\0\0", 4)) golang = 1;
  } if (golang && !k) k = 1;
end: close(f); return k;
}
/** 4: it starts containers: what runs in one can't be seen, so Kural reads its words. Also behind a link with another name. */
static int boxes(const char *p) {
  char r[PATH_MAX]; for (int i = 0; i < 2; i++) { const char *b = strrchr(p, '/'); b = b ? b + 1 : p; if (!strcmp(b, "docker") || !strcmp(b, "podman") || !strcmp(b, "nerdctl") || !strcmp(b, "docker-compose") || !strcmp(b, "podman-compose")) return 4; struct stat s; if (i || lstat(p, &s) || !S_ISLNK(s.st_mode) || !realpath(p, r)) return 0; p = r; }
  return 0;
}
/** Where the shell's search would find it. */
static const char *where(const char *p, char *b, size_t max) {
  if (strchr(p, '/')) return p; const char *l = value(environ, "PATH"); if (!l) l = "/bin:/usr/bin"; size_t n = strlen(p); for (;;) { const char *e = strchrnul(l, ':'); size_t d = e - l; if (d + n + 2 < max) { memcpy(b, l, d); if (d) b[d++] = '/'; memcpy(b + d, p, n + 1); struct stat s; if (!access(b, X_OK) && !stat(b, &s) && S_ISREG(s.st_mode)) return b; } if (!*e) return p; l = e + 1; }
}
/** Is the guard's folder in this PATH? */
static int guarded(const char *p) { size_t k = strlen(bin); for (; p && *p; p += strcspn(p, ":"), p += *p == ':') if (strcspn(p, ":") == k && !memcmp(p, bin, k)) return 1; return !k; }
/** How much with() needs for the texts that have no fixed length. */
static size_t room(char *const *env) { const char *o = value(env, "LD_PRELOAD"), *p = value(env, "PATH"); return strlen(self) + (o ? strlen(o) : 0) + 2 * strlen(bin) + (p ? strlen(p) : 0) + 128; }
/** Fills l with env and what must be in it: this file, whom to ask, and the guard's folder in PATH. strip: without this file. */
static void with(char **l, char *const *env, char *pre, size_t max, char *a, char *b, char *c, int strip) {
  const char *way = value(env, "PATH"); int put_ = !guarded(way);
  int n = 0, id = 0; const char *old = value(env, "LD_PRELOAD"); for (; env && *env; env++) { if (!strncmp(*env, "LD_PRELOAD=", 11) || !strncmp(*env, "KURAL_BARRIER=", 14) || !strncmp(*env, "KURAL_GUARD=", 12) || !strncmp(*env, "KURAL_BARRIER_UP=", 17) || !strncmp(*env, "KURAL_BARRIER_BIN=", 18) || (put_ && !strncmp(*env, "PATH=", 5)) || (testing && !strncmp(*env, "KURAL_BARRIER_TEST=", 19))) continue; if (!strncmp(*env, "KURAL_CMD=", 10)) id = 1; l[n++] = *env; }
  struct text t = { pre, 0, max }; put(&t, "LD_PRELOAD="); if (!strip) put(&t, self); if (old) { size_t k = strlen(self); while (*old) { size_t w = strcspn(old, ": "); if (w && !(w == k && !memcmp(old, self, k)) && t.n + w + 2 < max) { if (t.s[t.n - 1] != '=') put(&t, ":"); memcpy(t.s + t.n, old, w); t.n += w; t.s[t.n] = 0; } old += w; while (*old == ':' || *old == ' ') old++; } } if (t.s[t.n - 1] != '=') l[n++] = pre;
  if (bin[0]) { size_t k = t.n + 1; t = (struct text){ pre + k, 0, max - k }; put(&t, "KURAL_BARRIER_BIN="); put(&t, bin); l[n++] = t.s; if (put_) { k += t.n + 1; t = (struct text){ pre + k, 0, max - k }; put(&t, "PATH="); put(&t, bin); put(&t, ":"); put(&t, way && *way ? way : "/usr/local/bin:/usr/bin:/bin"); l[n++] = t.s; } }
  t = (struct text){ a, 0, 160 }; put(&t, "KURAL_BARRIER="); put(&t, sock); l[n++] = a; t = (struct text){ b, 0, 160 }; put(&t, "KURAL_GUARD="); put(&t, chat); l[n++] = b; if (testing) l[n++] = "KURAL_BARRIER_TEST=1"; if (!id && cmd[0]) { t = (struct text){ c, 0, 160 }; put(&t, "KURAL_CMD="); put(&t, cmd); l[n++] = c; } l[n] = NULL;
}
#define NEXT(path, search, argv, env, call, fail) \
  on(); if (!self[0]) return call; int k_ = 0, n_ = 0; { char w_[PATH_MAX]; const char *p_ = search ? where(path, w_, sizeof w_) : path; int e_ = errno; k_ = boxes(p_); if (!k_) k_ = kind(p_); if (k_ && !quiet && !ask("exec", p_, k_, "program", argv)) { say(p_, 1u << 20, mark("exec", p_, 0)); errno = EACCES; return fail; } errno = e_; } \
  char *const *from_ = env; for (; from_ && from_[n_]; n_++) if (n_ > 60000) return call; size_t m_ = room(env); char **env_ = alloca((n_ + 10) * sizeof *env_), *pre_ = alloca(m_), a_[160], b_[160], c_[160]; with(env_, env, pre_, m_, a_, b_, c_, k_ == 2);
OUT int execve(const char *p, char *const v[], char *const e[]) { NEXT(p, 0, v, e, r_execve(p, v, e), -1) return r_execve(p, v, env_); }
OUT int execvpe(const char *p, char *const v[], char *const e[]) { NEXT(p, 1, v, e, r_execvpe(p, v, e), -1) return r_execvpe(p, v, env_); }
OUT int execv(const char *p, char *const v[]) { return execve(p, v, environ); }
OUT int execvp(const char *p, char *const v[]) { return execvpe(p, v, environ); }
OUT int fexecve(int f, char *const v[], char *const e[]) { char p[40]; struct text t = { p, 0, sizeof p }; put(&t, "/proc/self/fd/"); num(&t, f); NEXT(p, 0, v, e, r_fexecve(f, v, e), -1) return r_fexecve(f, v, env_); }
#define LIST va_list v; int n = 1; va_start(v, a); while (va_arg(v, char *)) n++; va_end(v); char **l = alloca((n + 2) * sizeof *l); l[0] = (char *)a; va_start(v, a); for (int i = 1; i <= n; i++) l[i] = va_arg(v, char *);
OUT int execl(const char *p, const char *a, ...) { LIST va_end(v); return execve(p, l, environ); }
OUT int execlp(const char *p, const char *a, ...) { LIST va_end(v); return execvpe(p, l, environ); }
OUT int execle(const char *p, const char *a, ...) { LIST char *const *e = va_arg(v, char *const *); va_end(v); return execve(p, l, e); }
OUT int posix_spawn(pid_t *i, const char *p, const posix_spawn_file_actions_t *f, const posix_spawnattr_t *t, char *const v[], char *const e[]) { NEXT(p, 0, v, e, r_spawn(i, p, f, t, v, e), EACCES) return r_spawn(i, p, f, t, v, env_); }
OUT int posix_spawnp(pid_t *i, const char *p, const posix_spawn_file_actions_t *f, const posix_spawnattr_t *t, char *const v[], char *const e[]) { NEXT(p, 1, v, e, r_spawnp(i, p, f, t, v, e), EACCES) return r_spawnp(i, p, f, t, v, env_); }
OUT int execveat(int d, const char *p, char *const v[], char *const e[], int fl) { char q[PATH_MAX]; struct text t = { q, 0, sizeof q }; if (p[0] != '/' && d != AT_FDCWD) { put(&t, "/proc/self/fd/"); num(&t, d); if (*p) put(&t, "/"); } put(&t, p); NEXT(q, 0, v, e, r_execveat(d, p, v, e, fl), -1) return r_execveat(d, p, v, env_, fl); }

// ---- what the C library starts by itself never comes through execve() above, and it takes the environment as it stands (6D2: a program that empties
// it and calls system()). So system() is written out here, and popen() and wordexp() see an environment that is whole while they work.
OUT int system(const char *c) {
  if (!c) return 1; struct sigaction ig = { .sa_handler = SIG_IGN }, i, q; sigset_t m, old, d; sigemptyset(&ig.sa_mask); sigaction(SIGINT, &ig, &i); sigaction(SIGQUIT, &ig, &q); sigemptyset(&m); sigaddset(&m, SIGCHLD); sigprocmask(SIG_BLOCK, &m, &old);
  posix_spawnattr_t a; posix_spawnattr_init(&a); sigemptyset(&d); if (i.sa_handler != SIG_IGN) sigaddset(&d, SIGINT); if (q.sa_handler != SIG_IGN) sigaddset(&d, SIGQUIT); posix_spawnattr_setsigmask(&a, &old); posix_spawnattr_setsigdefault(&a, &d); posix_spawnattr_setflags(&a, POSIX_SPAWN_SETSIGMASK | POSIX_SPAWN_SETSIGDEF);
  char *v[] = { "sh", "-c", (char *)c, NULL }; pid_t p; int s = 0, e = posix_spawn(&p, "/bin/sh", NULL, &a, v, environ); if (e) s = W_EXITCODE(127, 0); else while (waitpid(p, &s, 0) < 0) if (errno != EINTR) { s = -1; break; }
  posix_spawnattr_destroy(&a); e = errno; sigaction(SIGINT, &i, NULL); sigaction(SIGQUIT, &q, NULL); sigprocmask(SIG_SETMASK, &old, NULL); errno = e; return s;
}
/** The whole environment, kept: another thread may have taken it over meanwhile (setenv), then it stays. */
static char **whole(void) {
  int n = 0; for (char **x = environ; x && *x; x++) n++; size_t m = room(environ); char *b = malloc((n + 10) * sizeof(char *) + m + 480); if (!b || !self[0]) { free(b); return NULL; }
  char **l = (char **)b, *t = b + (n + 10) * sizeof(char *); with(l, environ, t, m, t + m, t + m + 160, t + m + 320, 0); return l;
}
#define WHOLE(type, call) on(); int e_; char **was_ = environ, **l_ = whole(); if (l_) environ = l_; type r_ = call; e_ = errno; if (l_ && environ == l_) { environ = was_; free(l_); } errno = e_; return r_;
OUT FILE *popen(const char *c, const char *m) { WHOLE(FILE *, r_popen(c, m)) }
OUT int wordexp(const char *restrict s, wordexp_t *restrict w, int f) { WHOLE(int, r_wordexp(s, w, f)) }

// ---- a program that asks the C library itself for connect() or system() (Python's ctypes) gets the ones above
static const struct { const char *n; void *f; } OURS[] = {
#define O(x) { #x, (void *)x },
  O(connect) O(bind) O(sendto) O(sendmsg) O(sendmmsg) O(open) O(open64) O(openat) O(openat64) O(creat) O(creat64) O(fopen) O(fopen64) O(freopen) O(freopen64) O(execve) O(execvpe) O(execv) O(execvp) O(fexecve) O(execveat) O(execl) O(execlp) O(execle) O(posix_spawn) O(posix_spawnp) O(system) O(popen) O(wordexp) { NULL, NULL } };
// (RTLD_NEXT looks at who called: that one must stay a jump, or it would find the wrong library. barrier.test.js looks.)
OUT void *dlsym(void *h, const char *n) {
  if (__builtin_expect(!r_dlsym, 0)) find(); if (h != RTLD_NEXT && n) for (int i = 0; OURS[i].n; i++) if (!strcmp(OURS[i].n, n)) { Dl_info d; void *x = r_dlsym(h, n); return x && dladdr(x, &d) && d.dli_fname && strstr(d.dli_fname, "/libc.so") ? OURS[i].f : x; }
  return r_dlsym(h, n);
}
