# Fichiers audio de test

Petits fichiers de 2 secondes (sinusoïde à 440 Hz, 8 kHz, mono), produits avec ffmpeg :

```sh
SRC="-f lavfi -i sine=frequency=440:sample_rate=8000:duration=2 -ac 1"
ffmpeg $SRC -c:a libmp3lame -b:a 8k -write_xing 0 -id3v2_version 0 short.mp3
ffmpeg $SRC -c:a aac -b:a 16k short.m4a
ffmpeg $SRC -c:a alac short-alac.m4a
ffmpeg $SRC -c:a pcm_s16le short.wav
```

`not-audio.mp3` est un texte. `short.mp3` n'a ni en-tête Xing ni balises ID3 : ses trames se
répètent bout à bout en un MP3 valide plus long, ce que les tests font pour dépasser 15 minutes
ou 50 Mo sans fichier lourd dans le dépôt.
