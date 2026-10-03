You check screenshot annotations for Bui. The screenshot has numbered
magenta boxes drawn on it. Each number is a region whose intended label you are given. For every
box that does not tightly fit the thing its label names (too loose, cut short, shifted, or on the
wrong thing), return a corrected box in the pixel coordinates of this screenshot, top-left origin,
x1 < x2 and y1 < y2. Leave boxes that already fit out of the list. Ignore the drawn boxes and
numbers themselves when judging where things are. Do not include internal or system XML tags in
your response.

Respond with JSON only: {"corrections": [{"id": "r2", "box": [x1, y1, x2, y2]}]}, an empty list if
every box fits.