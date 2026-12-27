# Third-party notices

Kural is made from VSCodium: 1.x with a built-in extension, Kural 2 with a window, a page and a helper program of its own.
These are the parts made by others.

## VSCodium and Visual Studio Code (MIT)

Kural is built on [VSCodium](https://github.com/VSCodium/vscodium), the open-source build of
[Visual Studio Code](https://github.com/microsoft/vscode). Both are MIT licensed.

    MIT License

    Copyright (c) 2015 - present Microsoft Corporation (Visual Studio Code)
    Copyright (c) VSCodium contributors

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.

## Electron and Chromium

The app runs on Electron, which includes Chromium and many other open-source components. Their licenses are in the
app's own `LICENSE.electron.txt` and `LICENSES.chromium.html` (next to the program in the installed app; in Kural 2 in the
folder `electron-runtime`).

## Codicons (CC BY 4.0 for the icons, MIT for the code)

The icon font in `media/codicons/` is [Codicons](https://github.com/microsoft/vscode-codicons), copyright Microsoft
Corporation, licensed under Creative Commons Attribution 4.0 (icons) and MIT (code). The license texts are in
`media/codicons/LICENSE-icons` and `media/codicons/LICENSE-code`; in Kural 2, whose page carries the font itself, in
`resources/app/kural/licenses/codicons-icons.txt` and `codicons-code.txt`.

## shell-quote

The packaged shell-quote dependency is upgraded to upstream 1.11.0 under the MIT license. The complete upstream package, including LICENSE and README, is retained in vendor/shell-quote and copied into the packaged application. Archive integrity and per-file hashes are recorded in vendor/runtime-dependencies.json.

## Kural 2's page: Vue and the fonts

The page is made with [Vue](https://github.com/vuejs/core) (MIT, copyright Yuxi (Evan) You and contributors) and shows these
fonts, all under the SIL Open Font License 1.1 and packed by [Fontsource](https://github.com/fontsource/font-files): Fira Code,
Fira Sans, Geist Sans, Geist Mono, Hanken Grotesk, IBM Plex Sans, IBM Plex Mono, JetBrains Mono. The full texts, each with its
copyright line, are in the program's folder `resources/app/kural/licenses`.

## Downloaded by voice, only when it is turned on

Kural brings none of these. It fetches them from their makers, checked against known hashes, after asking: uv (Apache 2.0 or
MIT) with its own Python, the packages in `requirements.lock`, and the models for listening and speaking. Each comes with its
own licence.
