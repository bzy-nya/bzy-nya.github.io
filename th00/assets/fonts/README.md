# Chinese webfont

`wenkai-screen.woff2` is a web-only subset of [LXGW WenKai Screen v1.530](https://github.com/lxgw/LxgwWenKai-Screen/releases/tag/v1.530), Regular 400. The [upstream SIL Open Font License](https://github.com/lxgw/LxgwWenKai-Screen/blob/v1.530/OFL.txt) is included in [OFL.txt](OFL.txt).

The subset uses only the proportional Screen face from [lxgw-wenkai-screen-web 1.530.0](https://www.npmjs.com/package/lxgw-wenkai-screen-web/v/1.530.0). It covers Chinese characters and punctuation in the control panel, game scripts and music captions. ASCII letters and digits use the existing Latin faces.

To refresh the font after changing game text, run these commands from the repository root with Python 3.13. The script also updates the font URL in `css/styles.css` and the stylesheet URL in `index.html`. Publish all three files together so cached pages pick up the new glyphs.

```sh
work=$(mktemp -d)
python3 -m venv "$work/venv"
"$work/venv/bin/python" -m pip install fonttools==4.69.1 brotli==1.2.1
curl -fL https://registry.npmjs.org/lxgw-wenkai-screen-web/-/lxgw-wenkai-screen-web-1.530.0.tgz -o "$work/web.tgz"
"$work/venv/bin/python" th00/tools/subset_wenkai.py "$work/web.tgz"
```
