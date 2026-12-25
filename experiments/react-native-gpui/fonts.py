"""Usage: fonts.py <node_modules> <out dir>

GPUI finds a font by the family name inside the file and has no alias table that an app can fill
without its own loader. The app names fonts the Expo way (`Inter_500Medium`), so write copies of
the font files with those family names. The GTK build does the same job with linux/fonts.conf.
"""
import sys
from pathlib import Path

from fontTools.ttLib import TTFont

PACKAGES = {"Inter": "inter", "JetBrainsMono": "jetbrains-mono"}
FACES = {"Inter": ["400Regular", "500Medium", "600SemiBold", "700Bold"],
         "JetBrainsMono": ["400Regular", "500Medium"]}

modules, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
for family, faces in FACES.items():
    for face in faces:
        name = f"{family}_{face}"
        font = TTFont(modules / "@expo-google-fonts" / PACKAGES[family] / face / f"{name}.ttf")
        for record in font["name"].names:
            if record.nameID in (1, 4, 6, 16):
                record.string = name
            elif record.nameID in (2, 17):
                record.string = "Regular"
        font.save(out / f"{name}.ttf")
