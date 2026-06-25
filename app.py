#!/usr/bin/env python3
import os
import sys
import socket
from pathlib import Path
from flask import Flask, request, jsonify, render_template, send_from_directory

app = Flask(__name__)

# Configure folders relative to the application directory
BASE_DIR = Path(__file__).resolve().parent
AUDIO_DIR = BASE_DIR / "static" / "audio"
TEXT_DIR = BASE_DIR / "static" / "text"
AMBIENT_DIR = BASE_DIR / "static" / "ambient"

# Ensure directories exist
AUDIO_DIR.mkdir(parents=True, exist_ok=True)
TEXT_DIR.mkdir(parents=True, exist_ok=True)
AMBIENT_DIR.mkdir(parents=True, exist_ok=True)

# Default voice settings if not specified
DEFAULT_VOICE = "Rachel"
MODEL_ID = "eleven_multilingual_v2"


def get_local_ip():
    """Get the local network IP address of the computer running the server."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        # doesn't even have to be reachable
        s.connect(("10.255.255.255", 1))
        IP = s.getsockname()[0]
    except Exception:
        IP = "127.0.0.1"
    finally:
        s.close()
    return IP


def get_elevenlabs_client(api_key=None):
    """Retrieve ElevenLabs client using the provided key or env variable."""
    if not api_key:
        api_key = request.headers.get("X-API-Key") or os.environ.get("ELEVENLABS_API_KEY")
    
    if not api_key or api_key.strip() == "":
        return None, "API Key is missing. Please set the ELEVENLABS_API_KEY environment variable or enter it in the settings."

    try:
        from elevenlabs.client import ElevenLabs
        return ElevenLabs(api_key=api_key), None
    except ImportError:
        return None, "ElevenLabs library is not installed. Please run 'pip install elevenlabs'."
    except Exception as e:
        return None, f"Failed to initialize ElevenLabs client: {str(e)}"


@app.route("/")
def index():
    """Render the main single-page application dashboard."""
    return render_template("index.html")


@app.route("/api/status", methods=["GET"])
def get_status():
    """Check if the environment variable API key is present."""
    has_env_key = bool(os.environ.get("ELEVENLABS_API_KEY"))
    return jsonify({
        "status": "ready" if has_env_key else "needs_key",
        "has_env_key": has_env_key
    })


@app.route("/api/ambient", methods=["GET"])
def get_ambient_tracks():
    """List local ambient files and return default streaming fallbacks."""
    tracks = [
        {"id": "none", "name": "None (Silence)", "url": ""},
        {"id": "rain", "name": "Serene Rain", "url": "https://assets.mixkit.co/active_storage/sfx/1657/1657-84.wav"},
        {"id": "ocean", "name": "Gentle Waves", "url": "https://assets.mixkit.co/active_storage/sfx/2513/2513-84.wav"},
        {"id": "forest", "name": "Forest Stream", "url": "https://assets.mixkit.co/active_storage/sfx/2527/2527-84.wav"}
    ]
    
    if AMBIENT_DIR.exists():
        for f in sorted(AMBIENT_DIR.glob("*.mp3")):
            tracks.append({
                "id": f.stem,
                "name": f.stem.replace("_", " ").replace("-", " ").title() + " (Local)",
                "url": f"/static/ambient/{f.name}"
            })
            
    return jsonify({"tracks": tracks})


@app.route("/api/voices", methods=["GET"])
def get_voices():
    """Fetch available voices from ElevenLabs."""
    client, error = get_elevenlabs_client()
    if error:
        # Return fallback default voices if no key is provided yet, to allow previewing UI
        return jsonify({
            "error": error,
            "voices": [
                {"voice_id": "21m00Tcm4TlvDq8ikWAM", "name": "Rachel", "description": "Calm female voice"},
                {"voice_id": "AZnzlk1XvdvUeBnXmlld", "name": "Domi", "description": "Lively female voice"},
                {"voice_id": "EXAVITQu4vr4xnSDxMaL", "name": "Bella", "description": "Soft female voice"},
                {"voice_id": "ErXwobaYiN019PkySvjV", "name": "Antoni", "description": "Deep male voice"},
                {"voice_id": "IKne3meq5aSn9XLyUdCD", "name": "Charlie", "description": "Casual male voice"},
                {"voice_id": "LcfcDJNvx24C16Zb1I3m", "name": "Daniel", "description": "Calm, reverent male voice"},
                {"voice_id": "VR6AhrwIghNLBUrkDC8m", "name": "George", "description": "Warm male voice"}
            ]
        })

    try:
        voices_response = client.voices.get_all()
        voices_list = []
        for v in voices_response.voices:
            voices_list.append({
                "voice_id": v.voice_id,
                "name": v.name,
                "description": v.description or v.category or "ElevenLabs voice"
            })
        # Sort voices alphabetically
        voices_list.sort(key=lambda x: x["name"])
        return jsonify({"voices": voices_list})
    except Exception as e:
        # Fallback to standard voices if key is restricted or network is down
        fallback_voices = [
            {"voice_id": "21m00Tcm4TlvDq8ikWAM", "name": "Rachel", "description": "Calm female voice (Default)"},
            {"voice_id": "AZnzlk1XvdvUeBnXmlld", "name": "Domi", "description": "Lively female voice"},
            {"voice_id": "EXAVITQu4vr4xnSDxMaL", "name": "Bella", "description": "Soft female voice"},
            {"voice_id": "ErXwobaYiN019PkySvjV", "name": "Antoni", "description": "Deep male voice"},
            {"voice_id": "IKne3meq5aSn9XLyUdCD", "name": "Charlie", "description": "Casual male voice"},
            {"voice_id": "LcfcDJNvx24C16Zb1I3m", "name": "Daniel", "description": "Calm, reverent male voice"},
            {"voice_id": "VR6AhrwIghNLBUrkDC8m", "name": "George", "description": "Warm male voice"}
        ]
        return jsonify({
            "warning": f"Voices loaded via local fallback due to key permissions",
            "voices": fallback_voices
        })


@app.route("/api/synthesize", methods=["POST"])
def synthesize_prayer():
    """Convert text prayer to audio."""
    client, error = get_elevenlabs_client()
    if error:
        return jsonify({"error": error}), 400

    data = request.json or {}
    text = data.get("text", "").strip()
    voice = data.get("voice", DEFAULT_VOICE)
    title = data.get("title", "").strip()
    stability = float(data.get("stability", 0.6))
    similarity_boost = float(data.get("similarity_boost", 0.8))
    style = float(data.get("style", 0.15))

    if not text:
        return jsonify({"error": "Prayer text cannot be empty."}), 400

    # Generate a clean filename from title or use a timestamp
    import re
    from datetime import datetime
    
    clean_title = re.sub(r'[^a-zA-Z0-9_\- ]', '', title) if title else ""
    clean_title = clean_title.strip().replace(" ", "_")
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    
    filename_base = f"prayer_{clean_title}_{timestamp}" if clean_title else f"prayer_{timestamp}"
    audio_filename = f"{filename_base}.mp3"
    text_filename = f"{filename_base}.txt"

    audio_path = AUDIO_DIR / audio_filename
    text_path = TEXT_DIR / text_filename

    try:
        from elevenlabs import VoiceSettings
        audio_stream = client.text_to_speech.convert(
            voice_id=voice,
            model_id=MODEL_ID,
            text=text,
            voice_settings=VoiceSettings(
                stability=stability,
                similarity_boost=similarity_boost,
                style=style,
                use_speaker_boost=True
            ),
        )

        # Save audio
        with open(audio_path, "wb") as f:
            for chunk in audio_stream:
                if chunk:
                    f.write(chunk)

        # Save text alongside the audio
        with open(text_path, "w", encoding="utf-8") as f:
            f.write(text)

        # Try to find voice name from voice ID
        voice_name = voice
        try:
            voices_response = client.voices.get_all()
            for v in voices_response.voices:
                if v.voice_id == voice:
                    voice_name = v.name
                    break
        except Exception:
            pass

        # Write metadata file
        import json
        metadata_path = TEXT_DIR / f"{filename_base}.json"
        with open(metadata_path, "w", encoding="utf-8") as f:
            json.dump({
                "title": title or "Untitled Prayer",
                "voice_id": voice,
                "voice_name": voice_name,
                "date": datetime.now().strftime("%Y-%m-%d %I:%M %p"),
                "chars": len(text),
                "settings": {
                    "stability": stability,
                    "similarity_boost": similarity_boost,
                    "style": style
                }
            }, f, indent=2)

        return jsonify({
            "success": True,
            "filename": audio_filename,
            "title": title or "Untitled Prayer",
            "voice_name": voice_name,
            "chars": len(text),
            "audio_url": f"/static/audio/{audio_filename}"
        })

    except Exception as e:
        # Cleanup incomplete files
        if audio_path.exists():
            audio_path.unlink()
        if text_path.exists():
            text_path.unlink()
        return jsonify({"error": f"Synthesis failed: {str(e)}"}), 500


@app.route("/api/library", methods=["GET"])
def get_library():
    """List all generated prayers in the static library folder."""
    import json
    prayers = []
    
    if not AUDIO_DIR.exists():
        return jsonify({"prayers": []})

    for audio_file in sorted(AUDIO_DIR.glob("*.mp3"), key=os.path.getmtime, reverse=True):
        filename_base = audio_file.stem
        text_file = TEXT_DIR / f"{filename_base}.txt"
        metadata_file = TEXT_DIR / f"{filename_base}.json"

        # Read prayer text
        prayer_text = ""
        if text_file.exists():
            try:
                prayer_text = text_file.read_text(encoding="utf-8")
            except Exception:
                prayer_text = "(Could not load text)"

        # Read metadata
        title = filename_base.replace("prayer_", "").replace("_", " ")
        voice_name = "Rachel"
        date_str = datetime_from_timestamp(audio_file.stat().st_mtime)
        chars = len(prayer_text)
        
        if metadata_file.exists():
            try:
                meta = json.loads(metadata_file.read_text(encoding="utf-8"))
                title = meta.get("title", title)
                voice_name = meta.get("voice_name", voice_name)
                date_str = meta.get("date", date_str)
                chars = meta.get("chars", chars)
            except Exception:
                pass

        prayers.append({
            "filename": audio_file.name,
            "title": title,
            "voice_name": voice_name,
            "date": date_str,
            "chars": chars,
            "text": prayer_text,
            "audio_url": f"/static/audio/{audio_file.name}",
            "size": f"{audio_file.stat().st_size / 1024:.1f} KB"
        })

    return jsonify({"prayers": prayers})


def datetime_from_timestamp(ts):
    """Format file timestamp into human-readable date."""
    from datetime import datetime
    dt = datetime.fromtimestamp(ts)
    return dt.strftime("%Y-%m-%d %I:%M %p")


@app.route("/api/library/<filename>", methods=["DELETE"])
def delete_prayer(filename):
    """Delete a prayer's audio, text, and metadata files from the library."""
    audio_path = AUDIO_DIR / filename
    filename_base = Path(filename).stem
    text_path = TEXT_DIR / f"{filename_base}.txt"
    metadata_path = TEXT_DIR / f"{filename_base}.json"

    deleted_any = False
    
    try:
        if audio_path.exists():
            audio_path.unlink()
            deleted_any = True
        if text_path.exists():
            text_path.unlink()
            deleted_any = True
        if metadata_path.exists():
            metadata_path.unlink()
            deleted_any = True

        if deleted_any:
            return jsonify({"success": True, "message": f"Deleted {filename} successfully."})
        else:
            return jsonify({"error": "File not found"}), 404
    except Exception as e:
        return jsonify({"error": f"Failed to delete file: {str(e)}"}), 500


@app.route("/api/upload-batch", methods=["POST"])
def upload_batch():
    """Handle drag-and-drop batch upload of .txt prayer files and synthesize them."""
    client, error = get_elevenlabs_client()
    if error:
        return jsonify({"error": error}), 400

    if "files" not in request.files and not request.files:
        return jsonify({"error": "No files uploaded."}), 400

    voice = request.form.get("voice", DEFAULT_VOICE)
    stability = float(request.form.get("stability", 0.6))
    similarity_boost = float(request.form.get("similarity_boost", 0.8))
    style = float(request.form.get("style", 0.15))

    uploaded_files = request.files.getlist("files")
    if not uploaded_files or (len(uploaded_files) == 1 and uploaded_files[0].filename == ""):
        return jsonify({"error": "No valid text files selected."}), 400

    results = []
    success_count = 0
    total_chars = 0

    from elevenlabs import VoiceSettings
    import json
    import re
    from datetime import datetime

    # Get voice name for metadata
    voice_name = voice
    try:
        voices_response = client.voices.get_all()
        for v in voices_response.voices:
            if v.voice_id == voice:
                voice_name = v.name
                break
    except Exception:
        pass

    for file in uploaded_files:
        if not file.filename.endswith(".txt"):
            results.append({"filename": file.filename, "status": "skipped", "error": "Not a .txt file"})
            continue

        try:
            content = file.read().decode("utf-8").strip()
            if not content:
                results.append({"filename": file.filename, "status": "skipped", "error": "Empty file content"})
                continue

            title = Path(file.filename).stem
            clean_title = re.sub(r'[^a-zA-Z0-9_\- ]', '', title).strip().replace(" ", "_")
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            
            filename_base = f"prayer_{clean_title}_{timestamp}"
            audio_filename = f"{filename_base}.mp3"
            text_filename = f"{filename_base}.txt"

            audio_path = AUDIO_DIR / audio_filename
            text_path = TEXT_DIR / text_filename
            metadata_path = TEXT_DIR / f"{filename_base}.json"

            # Call ElevenLabs
            audio_stream = client.text_to_speech.convert(
                voice_id=voice,
                model_id=MODEL_ID,
                text=content,
                voice_settings=VoiceSettings(
                    stability=stability,
                    similarity_boost=similarity_boost,
                    style=style,
                    use_speaker_boost=True
                ),
            )

            # Save files
            with open(audio_path, "wb") as f:
                for chunk in audio_stream:
                    if chunk:
                        f.write(chunk)

            with open(text_path, "w", encoding="utf-8") as f:
                f.write(content)

            with open(metadata_path, "w", encoding="utf-8") as f:
                json.dump({
                    "title": title.replace("_", " ").replace("-", " ").title(),
                    "voice_id": voice,
                    "voice_name": voice_name,
                    "date": datetime.now().strftime("%Y-%m-%d %I:%M %p"),
                    "chars": len(content),
                    "settings": {
                        "stability": stability,
                        "similarity_boost": similarity_boost,
                        "style": style
                    }
                }, f, indent=2)

            success_count += 1
            total_chars += len(content)
            results.append({
                "filename": file.filename,
                "status": "success",
                "chars": len(content),
                "audio_url": f"/static/audio/{audio_filename}"
            })

        except Exception as e:
            results.append({"filename": file.filename, "status": "failed", "error": str(e)})

    return jsonify({
        "success": True,
        "success_count": success_count,
        "total_files": len(uploaded_files),
        "total_chars": total_chars,
        "results": results
    })


if __name__ == "__main__":
    local_ip = get_local_ip()
    print("=" * 60)
    print("  PRAYER TO AUDIO CONVERTER IS STARTING")
    print(f"  * Local machine access: http://127.0.0.1:5001")
    print(f"  * Mobile phone/LAN access: http://{local_ip}:5001")
    print("=" * 60)
    
    # Run the server on port 5001 and bind to all network interfaces (0.0.0.0)
    app.run(host="0.0.0.0", port=5001, debug=True)
