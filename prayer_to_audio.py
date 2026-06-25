#!/usr/bin/env python3
"""
prayer_to_audio.py
------------------
Turn prayer text into natural-sounding MP3 audio using ElevenLabs.

Two modes:
  1) Single prayer  -> pass text directly or a .txt file
  2) Batch/library  -> point it at a folder of .txt files, get one MP3 each

This matches the "generate a rotating library once" strategy:
drop 20-150 prayers as .txt files in a folder, run once, get a library
of MP3s you can shuffle daily instead of regenerating every day.

SETUP (one time):
    pip install elevenlabs
    Get a free API key at https://elevenlabs.io (Profile -> API Keys)
    Set it as an environment variable so it's not hard-coded:
        macOS/Linux:  export ELEVENLABS_API_KEY="your_key_here"
        Windows:      setx ELEVENLABS_API_KEY "your_key_here"

USAGE:
    # Single prayer from inline text
    python prayer_to_audio.py --text "O God, steady my heart..." --out morning.mp3

    # Single prayer from a file
    python prayer_to_audio.py --file prayers/shower.txt

    # Batch: every .txt in ./prayers/ becomes an .mp3 in ./audio/
    python prayer_to_audio.py --folder prayers --outdir audio

    # List available voices so you can pick one you like
    python prayer_to_audio.py --list-voices

NOTE ON COST:
    ElevenLabs charges ~1 character = 1 credit. Free tier ~10k chars/month.
    A ~750-char prayer = ~750 chars. Building a 100-prayer library once
    costs ~75k chars (one month of the $22 Creator tier), then you reuse
    the MP3s forever. That's far cheaper than regenerating 20/day.
"""

import os
import sys
import argparse
from pathlib import Path

# A calm, warm voice works best for prayer. "Rachel" and "Charlotte" are
# soft female voices; "Daniel" and "George" are calm male voices.
# Run --list-voices to see everything on your account and grab exact IDs.
DEFAULT_VOICE = "Rachel"

# Voice settings tuned for slow, reverent delivery.
# Higher stability  = steadier, less expressive (good for calm prayer).
# Lower style       = less dramatic. Adjust to taste.
VOICE_SETTINGS = {
    "stability": 0.6,        # 0.0-1.0  -> higher = calmer/steadier
    "similarity_boost": 0.8, # 0.0-1.0  -> closeness to the original voice
    "style": 0.15,           # 0.0-1.0  -> keep low for a plain, sincere read
    "use_speaker_boost": True,
}

# Multilingual model handles English, Hindi, Telugu, etc.
MODEL_ID = "eleven_multilingual_v2"


def get_client(api_key=None):
    """Create the ElevenLabs client from the env var API key or provided argument."""
    if not api_key:
        api_key = os.environ.get("ELEVENLABS_API_KEY")
    if not api_key:
        sys.exit(
            "ERROR: Set your API key first:\n"
            '  export ELEVENLABS_API_KEY="your_key_here"   (macOS/Linux)\n'
            '  setx ELEVENLABS_API_KEY "your_key_here"     (Windows)\n'
        )
    try:
        from elevenlabs.client import ElevenLabs
    except ImportError:
        sys.exit("ERROR: Run 'pip install elevenlabs' first.")
    return ElevenLabs(api_key=api_key)


def list_voices(client):
    """Print available voices and their IDs."""
    voices = client.voices.get_all()
    print("\nAvailable voices:\n" + "-" * 40)
    for v in voices.voices:
        print(f"  {v.name:<20} id: {v.voice_id}")
    print("-" * 40)
    print("Use a name or id with --voice. Calm picks: Rachel, Charlotte, Daniel.\n")


def synthesize(client, text, out_path, voice, voice_settings=None):
    """Convert one block of text to an MP3 file."""
    text = text.strip()
    if not text:
        print(f"  (skipped empty text for {out_path})")
        return False

    settings = voice_settings if voice_settings else VOICE_SETTINGS

    try:
        from elevenlabs import VoiceSettings
        audio = client.text_to_speech.convert(
            voice_id=voice,
            model_id=MODEL_ID,
            text=text,
            voice_settings=VoiceSettings(**settings),
        )
        out_path = Path(out_path)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        with open(out_path, "wb") as f:
            for chunk in audio:
                if chunk:
                    f.write(chunk)
        print(f"  saved -> {out_path}  ({len(text)} chars)")
        return True
    except Exception as e:
        print(f"  ERROR generating {out_path}: {e}")
        return False


def main():
    p = argparse.ArgumentParser(description="Convert prayer text to MP3 audio.")
    p.add_argument("--text", help="Prayer text passed directly on the command line.")
    p.add_argument("--file", help="Path to a single .txt prayer file.")
    p.add_argument("--folder", help="Folder of .txt prayers for batch mode.")
    p.add_argument("--out", default="prayer.mp3", help="Output file (single mode).")
    p.add_argument("--outdir", default="audio", help="Output folder (batch mode).")
    p.add_argument("--voice", default=DEFAULT_VOICE, help="Voice name or ID.")
    p.add_argument("--list-voices", action="store_true", help="List voices and exit.")
    args = p.parse_args()

    client = get_client()

    if args.list_voices:
        list_voices(client)
        return

    total_chars = 0

    # Batch mode: every .txt in the folder -> one .mp3
    if args.folder:
        folder = Path(args.folder)
        txt_files = sorted(folder.glob("*.txt"))
        if not txt_files:
            sys.exit(f"No .txt files found in {folder}")
        print(f"Batch mode: {len(txt_files)} prayers -> {args.outdir}/")
        for txt in txt_files:
            text = txt.read_text(encoding="utf-8")
            total_chars += len(text.strip())
            out = Path(args.outdir) / (txt.stem + ".mp3")
            synthesize(client, text, out, args.voice)

    # Single file mode
    elif args.file:
        text = Path(args.file).read_text(encoding="utf-8")
        total_chars += len(text.strip())
        synthesize(client, text, args.out, args.voice)

    # Inline text mode
    elif args.text:
        total_chars += len(args.text.strip())
        synthesize(client, args.text, args.out, args.voice)

    else:
        sys.exit("Give me something: --text, --file, or --folder. See --help.")

    print(f"\nDone. Total characters used this run: {total_chars}")
    print("(Free tier ~10,000/month; Creator tier ~100,000/month.)")


if __name__ == "__main__":
    main()
