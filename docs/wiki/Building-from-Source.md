# Building from Source

Kural is VS Code with changes. Until now those changes were made on a finished VSCodium download. Kural can now also be
built from VS Code's own source, with its changes as patch files kept in this repository. This page says why, how to do
it, and what is still missing.

> [!NOTE]
> This is for people who build Kural themselves. If you only use Kural, nothing changes: the releases are still built
> from the VSCodium download. The source build is meant for Windows, Linux and the Mac. A Mac with
> Apple Silicon and Ubuntu (x64) build from source on their own computer; Windows builds from source on a Windows CI
> runner; Linux can also be tried from a Mac in a container (see below).

## Why

The changes were made to VS Code's code after it was packed ("minified": names one or two letters long). A VS Code update
can move the place a change needs, and then the change quietly doesn't apply. Some things can't be changed there at all.

Patches against the source are readable, can be made again against a new VS Code with Git, and a patch that no longer
fits stops the build. It is the way VSCodium itself builds VS Code, and the same idea as Cursor's own VS Code, but kept in
this repository.

## What it does

1. `vscode.lock` names the VS Code commit that VSCodium 1.140.06880 is built from.
2. `scripts/vscode/fetch.sh` fetches that commit and VSCodium's tag, applies Kural's patches (`patches/kural/`) first,
   then VSCodium's, and writes a `kuralSource` note into `product.json`.
3. `scripts/vscode/build.sh` compiles it.
4. The usual steps then run unchanged: the Electron runtime, `rebrand.py`, renaming and signing.

> [!NOTE]
> Kural has no source patches at the moment: the one-frame windows and the Projects bar's patches were removed with the
> Projects bar (Dec 2026). A source build is then the same editor as the VSCodium download, so `./install.sh` uses the
> download again by default; `--source` builds from source.

## Build it

### On a Mac with Apple Silicon

```bash
./install.sh --source            # build from source and install
KURAL_SOURCE=1 ./build-mac.sh    # only the files in dist/
```

Or the steps one by one:

```bash
scripts/vscode/fetch.sh --dry-run    # shows what it would do, changes nothing
scripts/vscode/fetch.sh              # into build/vscode-src
scripts/vscode/build.sh darwin-arm64
```

| You need | Why |
|---|---|
| About 30 to 60 minutes | The first `npm ci` and the compile. Later builds reuse `build/` |
| Node at the version in VS Code's `.nvmrc` | VS Code's build asks for it |
| Python | VS Code's native modules |
| Xcode command line tools (`xcode-select --install`) | Compiling native modules and signing |
| Several GB of disk | The source, its `node_modules` and the result. `build/` can be deleted any time |

`./install.sh` (or the build scripts without `KURAL_SOURCE=1`) downloads VSCodium instead and takes about a minute.

### On Ubuntu (x64)

```bash
./install.sh                     # build from source, make the .deb and install it (the default; --quick: VSCodium's .deb)
KURAL_SOURCE=1 ./make-deb.sh     # only the .deb in dist/
```

`./install.sh` first asks apt for what the build needs (it asks for your password through `sudo`). Or the steps
one by one:

```bash
scripts/vscode/fetch.sh --dry-run    # shows what it would do, changes nothing
scripts/vscode/fetch.sh              # into build/vscode-src (VSCodium's linux patches included)
scripts/vscode/build.sh --download-node linux-x64
KURAL_SOURCE=1 ./make-deb.sh         # uses build/vscode-out/linux-x64; not compiled again when it is up to date
```

| You need | Why |
|---|---|
| About 30 to 60 minutes | The first `npm ci` and the compile. Later builds reuse `build/` |
| An x64 computer, Ubuntu 22.04 or newer | The .deb is for amd64. Build on the oldest Ubuntu it should run on (22.04): VS Code's native modules need the glibc they were built with |
| `sudo apt install build-essential pkg-config git python3 libx11-dev libxkbfile-dev libsecret-1-dev libkrb5-dev` | The compiler and the libraries VS Code's native modules are built against |
| `curl`, `unzip`, `python3-pil` | The same as for the normal `./install.sh` |
| Node at the version in VS Code's `.nvmrc` | `build.sh --download-node` (and so `make-deb.sh`) keeps a checked private copy in `build/` |
| About 8 GB of memory and 20 GB of disk | The compile and `node_modules`. `build/` can be deleted any time |

`make-deb.sh` packages the app folder that `build.sh` made and writes the rest of the package (shell completions, the
workspace file type, the dependency list from VS Code's own `dep-lists.ts`) the way VS Code's own `.deb` task does. After
that it is the same as the normal build: the Electron runtime, `rebrand.py`, renaming, the .deb.

The manual workflow `Build from source (Mac and Ubuntu)` on GitHub does the same on an Ubuntu 22.04 runner (fetch, build,
`make-deb.sh`, install the .deb, open it on a virtual screen) and uploads the .deb as `linux-from-source`.

### On Windows (x64)

Windows builds from source on a Windows computer (in Git Bash) or the `windows` job of the **Build from source**
workflow, never on a Mac or Linux computer:

```bash
KURAL_SOURCE=1 ./build-win.sh    # in Git Bash on Windows
```

You need the Visual Studio 2022 C++ tools, the Windows SDK, Python with Pillow, Node at the version in
`build/vscode-src/.nvmrc` and NSIS. It does the same steps (fetch, `build.sh win32-x64`, then the Electron runtime,
`rebrand.py` and the installer). A build from source isn't signed. If you check Kural out on Windows, use
`git config core.autocrlf false` first: patches with Windows line ends don't apply. It has not been run yet, and the
releases keep using the VSCodium download until it has.

### Linux from a Mac, in a container

You don't need a Linux computer to try Kural on Linux. With Docker Desktop on the Mac:

```bash
scripts/linux-container/run.sh test                          # npm test in Ubuntu 22.04
scripts/linux-container/run.sh --platform linux/amd64 build  # the .deb from source (slow: emulation)
scripts/linux-container/run.sh --platform linux/amd64 live   # install it and open it on a virtual screen
scripts/linux-container/run.sh shell                         # a shell inside
```

| Mode | What it does |
|---|---|
| `test` | Runs `npm test` on a scratch copy of the repository inside the container. Your checkout is mounted read-only, so nothing is written to it |
| `build` | `KURAL_SOURCE=1 ./make-deb.sh` on a copy kept in the Docker volume `kural-linux-work-<arch>`, so the source, `node_modules` and the .deb never land in your checkout |
| `live` | Installs that .deb in a fresh container, starts a virtual screen with a small window manager (Xvfb and openbox), checks that the app opens a window and Kural's extension finishes starting |
| `shell` | A shell in the container (the repository at `/repo`, read-only) |
| `build-image`, `clean` | Build the Docker image again; remove the volume |

The container runs with `--rm`, without `--privileged` and without the host network; only the repository (read-only) and
the named volume are mounted. Electron runs with `--no-sandbox` there (a container has no user namespaces).

> [!NOTE]
> The default is the container's own architecture, `linux/arm64` on a Mac with Apple Silicon. VS Code can be built for
> arm64, but `make-deb.sh` and `scripts/vscode/build.sh` only know x64 today, so `test` works on both and `build` needs
> `--platform linux/amd64`, which Docker runs by emulation: with Rosetta (Docker Desktop's default on Apple Silicon) a build
> took about five minutes after the downloads on a Mac with 8 GB given to Docker, with QEMU expect hours, and give Docker 8 GB
> or more of memory and about 40 GB of disk. A program under emulation can fail once (the esbuild step with "write EPIPE"):
> run the same command again. `live` installs the x64 .deb that `build` made. A real arm64 build would need an arm64 platform in `build.sh`,
> the package architecture and dependency list in `make-deb.sh`, `electron_runtime.py` and `sbom.py`.

The container shows X11 behaviour only; Wayland isn't tried there. On the Mac's `test` run with arm64 one file,
`listen-host.test.js`, fails (the Listen voice is shipped for x64 on Linux only); with `--platform linux/amd64` it passes.

## The patches

None at the moment (`patches/kural/README.md` says how to make one). Kural's patches are made against Microsoft's
untouched VS Code, not against VSCodium's changed copy, and are applied before VSCodium's. To make one again after a VS
Code update, apply it with `git apply --3way` and fix what Git marks.

## What isn't checked yet

- The manual CI workflow (`build-from-source.yml`), all jobs.
- The Ubuntu build on a real runner. In the container above (24 Oct 2026, x64 under Rosetta) the .deb built, the app
  opened a window with Kural's extension running.
  Not tried: a real Linux desktop (GNOME, KDE), Wayland.
- Windows: the build from source has not been run on Windows. Wayland has not been tried.

The design, the options that were rejected and the risks (build time, the monthly VS Code update, disk space) are in
`docs/superpowers/specs/2026-10-24-vscode-source-build-design.md`.
