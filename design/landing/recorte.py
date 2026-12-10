# Solid glyph ink that the dotted version does not cover = dotted text cut off by its box.
import sys
from PIL import Image, ImageFilter, ImageChops
s = Image.open(sys.argv[1]).convert('L'); d = Image.open(sys.argv[2]).convert('L')
if s.size != d.size: print('pixel check: page size changed between screenshots'); sys.exit()
# ink only where the two differ: the dotted elements
diff = ImageChops.difference(s, d).point(lambda v: 255 if v > 60 else 0)
solida = s.point(lambda v: 255 if v < 110 else 0)
nucleo = ImageChops.multiply(solida, diff).filter(ImageFilter.MinFilter(5))   # thick solid ink of dotted text
puntos = d.point(lambda v: 255 if v < 200 else 0).filter(ImageFilter.MaxFilter(11))
falta = ImageChops.subtract(nucleo, puntos)
bb = falta.getbbox()
if bb:
    n = sum(falta.histogram()[255:])
    if n > 30:
        sc = 1
        print(f'dotted text cut off: {n} px of glyph without dots, around x {bb[0]}..{bb[2]}, y {bb[1]}..{bb[3]} (screenshot px)')
