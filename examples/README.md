# Examples

Each `.gl` program here compiles with `glyphc build` and matches its `.expect` file, as rule 11 of the merge gate requires. `put-one.gl` and `print-one.gl` both hold the walking-skeleton program of RFC 0104, `main io{put 1}`, with no final line end. Their `.expect` files give its output and exit status.

`layout-free.gl` is the migration example for RFC 0119: it has a leading space, two spaces, a space inside `(1)` and a line feed before the closing brace. Under RFC 0119 rule 1 these gaps are accepted, and it prints `1`.

`print-list.gl` is the example for RFC 0130: `main io{print 1,2}` prints `12` on one line. Its `.expect` file gives the output and exit status.
