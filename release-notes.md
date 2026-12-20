## QuickFilm 0.37: code on a slide is coloured

- **A code slide now colours its code**: keywords blue, text in quotes green, numbers orange, comments grey; the rest stays white.
- It knows four kinds of code and tells them apart by themselves: **R** (the default), **Python** (`def`, `import`, `None`…), **Power Query M** (`let`, `each`, `#"Name"`…) and **Excel formulas** (a line starting with `=`; function names such as `SUM` or `XLOOKUP` are coloured, cell references such as `A1` are not).
- In M, `#"Step name"` is a name, not a comment; `//` starts a comment there. In R and Python `#` does.
- The layout, the size and the pan from A to B are as before; only the colours are new. Every colour reads on the dark board (contrast 4.5 or more, measured).

**Tested on the PC (the colours on the drawn board, measured in pixels); not tested on a phone.**
