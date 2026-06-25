#!/bin/bash
# Serene launcher for Selah Prayer-to-Audio app
export ELEVENLABS_API_KEY="sk_921b960040291c7ce03eb1fb343c8310ccb9ec7a53bf2724"

echo "=================================================="
echo "  Starting Selah Local Server..."
echo "  Connect your phone to the same Wi-Fi network"
echo "=================================================="
./venv/bin/python app.py
