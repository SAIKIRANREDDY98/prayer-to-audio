/**
 * Selah — Core Client-Side Logic
 * Manages ElevenLabs API interaction, custom playback, and batch file uploads.
 */

document.addEventListener('DOMContentLoaded', () => {
    // -------------------------------------------------------------------------
    // 1. STATE & ELEMENTS
    // -------------------------------------------------------------------------
    const state = {
        apiKey: localStorage.getItem('elevenlabs_api_key') || '',
        envKeyActive: false,
        voices: [],
        ambientTracks: [],
        activeAudioUrl: '',
        activeTrackTitle: '',
        activeVoiceName: '',
        batchFiles: [],
        currentTab: 'tab-create',
        queueMode: true,
        shuffleMode: false
    };

    // Ambient audio instance (HTML5)
    const ambientAudio = new Audio();
    ambientAudio.loop = true;
    ambientAudio.volume = 0.15;

    // DOM Cache
    const el = {
        // App controls
        connectionBadge: document.getElementById('connection-badge'),
        btnOpenSettings: document.getElementById('btn-open-settings'),
        btnCloseSettings: document.getElementById('btn-close-settings'),
        settingsDrawer: document.getElementById('settings-drawer'),
        drawerOverlay: document.getElementById('drawer-overlay'),
        inputApiKey: document.getElementById('input-api-key'),
        btnToggleKeyVisibility: document.getElementById('btn-toggle-key-visibility'),
        envKeyDetected: document.getElementById('env-key-detected'),
        btnSaveSettings: document.getElementById('btn-save-settings'),
        phoneLanUrl: document.getElementById('phone-lan-url'),
        
        // Navigation Tabs
        navTabs: document.querySelectorAll('.nav-tab'),
        tabPanels: document.querySelectorAll('.tab-panel'),
        
        // Single Generator
        inputTitle: document.getElementById('input-title'),
        textareaText: document.getElementById('textarea-text'),
        charCounter: document.getElementById('char-counter'),
        creditsEstimator: document.getElementById('credits-estimator'),
        selectVoice: document.getElementById('select-voice'),
        btnToggleVoiceSettings: document.getElementById('btn-toggle-voice-settings'),
        voiceSettingsContent: document.getElementById('voice-settings-content'),
        
        // Voice Settings sliders
        sliderStability: document.getElementById('slider-stability'),
        sliderSimilarity: document.getElementById('slider-similarity'),
        sliderStyle: document.getElementById('slider-style'),
        valStability: document.getElementById('val-stability'),
        valSimilarity: document.getElementById('val-similarity'),
        valStyle: document.getElementById('val-style'),
        btnGenerate: document.getElementById('btn-generate'),
        generateBtnText: document.getElementById('generate-btn-text'),
        
        // Batch Upload
        dropZone: document.getElementById('drop-zone'),
        batchFileInput: document.getElementById('batch-file-input'),
        selectedFilesContainer: document.getElementById('selected-files-container'),
        selectedFilesCount: document.getElementById('selected-files-count'),
        selectedFilesList: document.getElementById('selected-files-list'),
        btnBatchGenerate: document.getElementById('btn-batch-generate'),
        batchLog: document.getElementById('batch-log'),
        
        // Library
        inputLibrarySearch: document.getElementById('input-library-search'),
        libraryLoading: document.getElementById('library-loading'),
        libraryEmpty: document.getElementById('library-empty'),
        libraryGrid: document.getElementById('library-grid'),
        
        // Custom Audio Player
        floatingAudioPlayer: document.getElementById('floating-audio-player'),
        playerTrackTitle: document.getElementById('player-track-title'),
        playerTrackVoice: document.getElementById('player-track-voice'),
        playerBtnShuffle: document.getElementById('player-btn-shuffle'),
        playerBtnRewind: document.getElementById('player-btn-rewind'),
        playerBtnPlay: document.getElementById('player-btn-play'),
        playerBtnForward: document.getElementById('player-btn-forward'),
        playerBtnRepeat: document.getElementById('player-btn-repeat'),
        playerTimeCurrent: document.getElementById('player-time-current'),
        playerTimeTotal: document.getElementById('player-time-total'),
        playerProgressTrack: document.getElementById('player-progress-track'),
        playerProgressFill: document.getElementById('player-progress-fill'),
        playerBtnSpeed: document.getElementById('player-btn-speed'),
        playerSpeedText: document.getElementById('player-speed-text'),
        speedDropdown: document.getElementById('speed-dropdown'),
        playerBtnDownload: document.getElementById('player-btn-download'),
        hiddenAudio: document.getElementById('hidden-html5-audio'),
        
        // Ambient Blend
        playerBtnAmbient: document.getElementById('player-btn-ambient'),
        ambientDropdown: document.getElementById('ambient-dropdown'),
        selectAmbientSound: document.getElementById('select-ambient-sound'),
        sliderAmbientVolume: document.getElementById('slider-ambient-volume'),
        valAmbientVolume: document.getElementById('val-ambient-volume'),
        
        // Modal Overlay for View Text
        prayerTextModal: document.getElementById('prayer-text-modal'),
        modalPrayerTitle: document.getElementById('modal-prayer-title'),
        modalPrayerMeta: document.getElementById('modal-prayer-meta'),
        modalPrayerText: document.getElementById('modal-prayer-text'),
        btnCloseModal: document.getElementById('btn-close-modal'),
        modalBtnPlay: document.getElementById('modal-btn-play'),
        modalBtnDownload: document.getElementById('modal-btn-download')
    };

    // -------------------------------------------------------------------------
    // 2. INITS & UTILS
    // -------------------------------------------------------------------------
    function init() {
        // Load initial key in settings input
        if (state.apiKey) {
            el.inputApiKey.value = state.apiKey;
        }

        // Print active local server addresses in settings box
        el.phoneLanUrl.innerText = `${window.location.protocol}//${window.location.hostname}${window.location.port ? ':' + window.location.port : ''}`;

        checkServerConfig();
        bindEvents();
        loadLibrary();
        fetchAmbientTracks();
    }

    function checkServerConfig() {
        fetch('/api/status')
            .then(res => res.json())
            .then(data => {
                state.envKeyActive = data.has_env_key;
                el.envKeyDetected.innerText = state.envKeyActive ? 'Yes (Loaded via Environment)' : 'No';
                
                updateConnectionState();
                fetchVoices();
            })
            .catch(err => {
                console.error('Error connecting to backend API status:', err);
                el.envKeyDetected.innerText = 'Server Error';
            });
    }

    function updateConnectionState() {
        if (state.apiKey || state.envKeyActive) {
            el.connectionBadge.className = 'connection-badge success';
            el.connectionBadge.querySelector('.label').innerText = 'API Connected';
        } else {
            el.connectionBadge.className = 'connection-badge error';
            el.connectionBadge.querySelector('.label').innerText = 'No API Key';
        }
    }

    function getActiveKeyHeader() {
        const headers = {};
        if (state.apiKey) {
            headers['X-API-Key'] = state.apiKey;
        }
        return headers;
    }

    // -------------------------------------------------------------------------
    // 3. EVENT BINDING
    // -------------------------------------------------------------------------
    function bindEvents() {
        // Settings panel open/close
        el.btnOpenSettings.addEventListener('click', () => toggleSettingsDrawer(true));
        el.btnCloseSettings.addEventListener('click', () => toggleSettingsDrawer(false));
        el.drawerOverlay.addEventListener('click', () => toggleSettingsDrawer(false));
        
        // Show/hide API key
        el.btnToggleKeyVisibility.addEventListener('click', () => {
            const isPassword = el.inputApiKey.type === 'password';
            el.inputApiKey.type = isPassword ? 'text' : 'password';
            el.btnToggleKeyVisibility.querySelector('i').className = isPassword ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
        });

        // Save settings
        el.btnSaveSettings.addEventListener('click', () => {
            const val = el.inputApiKey.value.trim();
            state.apiKey = val;
            if (val) {
                localStorage.setItem('elevenlabs_api_key', val);
            } else {
                localStorage.removeItem('elevenlabs_api_key');
            }
            updateConnectionState();
            toggleSettingsDrawer(false);
            fetchVoices(); // Reload voices with new key
            showToast('Settings saved successfully.', 'success');
        });

        // Tab selection routing
        el.navTabs.forEach(tab => {
            tab.addEventListener('click', () => {
                const target = tab.getAttribute('data-target');
                
                el.navTabs.forEach(t => t.classList.remove('active'));
                el.tabPanels.forEach(p => p.classList.remove('active'));
                
                tab.classList.add('active');
                document.getElementById(target).classList.add('active');
                state.currentTab = target;

                if (target === 'tab-library') {
                    loadLibrary();
                }
            });
        });

        // Single Synthesis character counter
        el.textareaText.addEventListener('input', () => {
            const len = el.textareaText.value.length;
            el.charCounter.innerText = `${len.toLocaleString()} chars`;
            el.creditsEstimator.innerText = `Est. ${len.toLocaleString()} credits`;
        });

        // Toggle Voice settings section accordion
        el.btnToggleVoiceSettings.addEventListener('click', () => {
            const parent = el.btnToggleVoiceSettings.parentElement;
            parent.classList.toggle('open');
        });

        // Sliders updates
        el.sliderStability.addEventListener('input', () => {
            el.valStability.innerText = `${el.sliderStability.value}%`;
        });
        el.sliderSimilarity.addEventListener('input', () => {
            el.valSimilarity.innerText = `${el.sliderSimilarity.value}%`;
        });
        el.sliderStyle.addEventListener('input', () => {
            el.valStyle.innerText = `${el.sliderStyle.value}%`;
        });

        // Single Synthesis Execution
        el.btnGenerate.addEventListener('click', handleSingleSynthesis);

        // Audio Player controls
        el.playerBtnPlay.addEventListener('click', toggleAudioPlayback);
        el.playerBtnRewind.addEventListener('click', () => { el.hiddenAudio.currentTime = Math.max(0, el.hiddenAudio.currentTime - 10); });
        el.playerBtnForward.addEventListener('click', () => { el.hiddenAudio.currentTime = Math.min(el.hiddenAudio.duration || 0, el.hiddenAudio.currentTime + 10); });
        
        el.playerProgressTrack.addEventListener('click', (e) => {
            const rect = el.playerProgressTrack.getBoundingClientRect();
            const clickPos = (e.clientX - rect.left) / rect.width;
            el.hiddenAudio.currentTime = clickPos * el.hiddenAudio.duration;
        });

        // Audio player speed dropdown triggers
        el.playerBtnSpeed.addEventListener('click', (e) => {
            e.stopPropagation();
            el.speedDropdown.classList.toggle('hidden');
            el.ambientDropdown.classList.add('hidden');
        });

        // Ambient dropdown trigger
        el.playerBtnAmbient.addEventListener('click', (e) => {
            e.stopPropagation();
            el.ambientDropdown.classList.toggle('hidden');
            el.speedDropdown.classList.add('hidden');
        });

        document.addEventListener('click', () => {
            el.speedDropdown.classList.add('hidden');
            el.ambientDropdown.classList.add('hidden');
        });

        // Prevent closing dropdown when clicking inside it
        el.ambientDropdown.addEventListener('click', (e) => {
            e.stopPropagation();
        });

        // Ambient selector change
        el.selectAmbientSound.addEventListener('change', () => {
            const url = el.selectAmbientSound.value;
            if (url) {
                ambientAudio.src = url;
                if (!el.hiddenAudio.paused) {
                    ambientAudio.play().catch(e => console.log("Ambient play failed:", e));
                }
            } else {
                ambientAudio.pause();
                ambientAudio.src = "";
            }
        });

        // Ambient volume slider
        el.sliderAmbientVolume.addEventListener('input', () => {
            const vol = el.sliderAmbientVolume.value;
            el.valAmbientVolume.innerText = `${vol}%`;
            ambientAudio.volume = parseFloat(vol) / 100;
        });

        el.speedDropdown.querySelectorAll('button').forEach(btn => {
            btn.addEventListener('click', () => {
                const speed = parseFloat(btn.getAttribute('data-speed'));
                el.hiddenAudio.playbackRate = speed;
                el.playerSpeedText.innerText = `${speed.toFixed(1)}x`;
                
                el.speedDropdown.querySelectorAll('button').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
            });
        });

        // Toggle Shuffle Mode
        el.playerBtnShuffle.addEventListener('click', () => {
            state.shuffleMode = !state.shuffleMode;
            el.playerBtnShuffle.classList.toggle('active', state.shuffleMode);
            showToast(state.shuffleMode ? 'Shuffle Mode enabled' : 'Shuffle Mode disabled', 'info');
        });

        // Toggle Repeat/Queue Mode
        el.playerBtnRepeat.addEventListener('click', () => {
            state.queueMode = !state.queueMode;
            el.playerBtnRepeat.classList.toggle('active', state.queueMode);
            showToast(state.queueMode ? 'Autoplay Next enabled' : 'Autoplay Next disabled', 'info');
        });

        // HTML5 Audio listeners
        el.hiddenAudio.addEventListener('timeupdate', updatePlaybackProgress);
        el.hiddenAudio.addEventListener('loadedmetadata', () => {
            el.playerTimeTotal.innerText = formatTime(el.hiddenAudio.duration);
        });
        el.hiddenAudio.addEventListener('ended', () => {
            el.playerBtnPlay.innerHTML = '<i class="fa-solid fa-play"></i>';
            el.playerProgressFill.style.width = '0%';
            el.playerTimeCurrent.innerText = '0:00';
            document.querySelectorAll('.prayer-card').forEach(c => c.classList.remove('playing'));
            
            // Sync ambient audio end
            ambientAudio.pause();
            ambientAudio.currentTime = 0;

            // Handle Playlist Queue Progression
            if (state.queueMode) {
                // Get all play buttons from currently visible/rendered cards
                const playBtns = Array.from(document.querySelectorAll('.btn-play-card')).filter(btn => btn.offsetParent !== null);
                if (playBtns.length > 0) {
                    let nextIdx = -1;
                    // Find index of currently finished track URL
                    const curIdx = playBtns.findIndex(btn => btn.getAttribute('data-url') === state.activeAudioUrl);
                    
                    if (state.shuffleMode) {
                        // Pick a random track
                        if (playBtns.length > 1) {
                            do {
                                nextIdx = Math.floor(Math.random() * playBtns.length);
                            } while (nextIdx === curIdx);
                        } else {
                            nextIdx = 0;
                        }
                    } else {
                        // Play next sequentially (loop around to 0 if at the end)
                        if (curIdx !== -1) {
                            nextIdx = (curIdx + 1) % playBtns.length;
                        } else {
                            nextIdx = 0;
                        }
                    }

                    if (nextIdx >= 0 && nextIdx < playBtns.length) {
                        const nextBtn = playBtns[nextIdx];
                        const nextUrl = nextBtn.getAttribute('data-url');
                        const nextTitle = nextBtn.getAttribute('data-title');
                        const nextVoice = nextBtn.getAttribute('data-voice');
                        
                        // Wait a tiny brief moment before starting next for realistic meditation pacing (1.2 seconds)
                        showToast(`Next prayer in queue: "${nextTitle}"...`, 'info');
                        setTimeout(() => {
                            playAudio(nextUrl, nextTitle, nextVoice);
                        }, 1200);
                    }
                }
            }
        });

        // Modal triggers
        el.btnCloseModal.addEventListener('click', () => el.prayerTextModal.classList.add('hidden'));
        el.prayerTextModal.addEventListener('click', (e) => {
            if (e.target === el.prayerTextModal) el.prayerTextModal.classList.add('hidden');
        });
        
        // Modal Action buttons
        el.modalBtnPlay.addEventListener('click', () => {
            el.prayerTextModal.classList.add('hidden');
            playAudio(state.activeAudioUrl, state.activeTrackTitle, state.activeVoiceName);
        });

        // Library search bar
        el.inputLibrarySearch.addEventListener('input', filterLibraryCards);

        // --- BATCH UPLOAD FUNCTIONALITY ---
        // Drag and drop events
        ['dragenter', 'dragover'].forEach(eventName => {
            el.dropZone.addEventListener(eventName, (e) => {
                e.preventDefault();
                el.dropZone.classList.add('dragover');
            }, false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            el.dropZone.addEventListener(eventName, (e) => {
                e.preventDefault();
                el.dropZone.classList.remove('dragover');
            }, false);
        });

        el.dropZone.addEventListener('drop', (e) => {
            const files = e.dataTransfer.files;
            handleFilesSelected(files);
        });

        el.dropZone.addEventListener('click', () => {
            el.batchFileInput.click();
        });

        el.batchFileInput.addEventListener('change', () => {
            handleFilesSelected(el.batchFileInput.files);
        });

        el.btnBatchGenerate.addEventListener('click', handleBatchSynthesis);
    }

    // -------------------------------------------------------------------------
    // 4. SETTINGS & DRAWER INTERACTS
    // -------------------------------------------------------------------------
    function toggleSettingsDrawer(open) {
        if (open) {
            el.settingsDrawer.classList.add('open');
            el.drawerOverlay.classList.add('open');
        } else {
            el.settingsDrawer.classList.remove('open');
            el.drawerOverlay.classList.remove('open');
        }
    }

    // Ambient sound fetcher
    function fetchAmbientTracks() {
        fetch('/api/ambient')
            .then(res => res.json())
            .then(data => {
                state.ambientTracks = data.tracks || [];
                renderAmbientDropdown();
            })
            .catch(err => {
                console.error("Error fetching background sounds:", err);
            });
    }

    function renderAmbientDropdown() {
        el.selectAmbientSound.innerHTML = '';
        state.ambientTracks.forEach(t => {
            const opt = document.createElement('option');
            opt.value = t.url;
            opt.innerText = t.name;
            el.selectAmbientSound.appendChild(opt);
        });
    }

    // -------------------------------------------------------------------------
    // 5. FETCH ELEVENLABS VOICES
    // -------------------------------------------------------------------------
    function fetchVoices() {
        const headers = getActiveKeyHeader();

        fetch('/api/voices', { headers })
            .then(res => res.json())
            .then(data => {
                state.voices = data.voices || [];
                renderVoiceDropdown();
            })
            .catch(err => {
                console.error('Error fetching voice profiles:', err);
                showToast('Failed to load ElevenLabs voices. Check API key config.', 'error');
            });
    }

    function renderVoiceDropdown() {
        el.selectVoice.innerHTML = '';
        if (state.voices.length === 0) {
            el.selectVoice.innerHTML = '<option value="">(Enter an API Key to fetch live accounts)</option>';
            return;
        }

        // Highlight recommended calming voices by placing them at the top
        const calmVoiceNames = ['Rachel', 'Charlotte', 'Daniel', 'George', 'Domi', 'Bella'];
        
        // Sort: Recommended first, then alphabetical
        const sorted = [...state.voices].sort((a, b) => {
            const aCalm = calmVoiceNames.includes(a.name);
            const bCalm = calmVoiceNames.includes(b.name);
            if (aCalm && !bCalm) return -1;
            if (!aCalm && bCalm) return 1;
            return a.name.localeCompare(b.name);
        });

        sorted.forEach(v => {
            const opt = document.createElement('option');
            opt.value = v.voice_id;
            
            const isCalm = calmVoiceNames.includes(v.name);
            opt.innerText = `${v.name} ${isCalm ? ' (Recommended Calm)' : ''} — ${v.description}`;
            el.selectVoice.appendChild(opt);
        });
    }

    // -------------------------------------------------------------------------
    // 6. SINGLE SPEECH SYNTHESIS
    // -------------------------------------------------------------------------
    function handleSingleSynthesis() {
        const text = el.textareaText.value.trim();
        const voice = el.selectVoice.value;
        const title = el.inputTitle.value.trim();

        if (!text) {
            showToast('Please enter text for your prayer first.', 'error');
            return;
        }
        if (!voice) {
            showToast('Please select a speech voice.', 'error');
            return;
        }

        // Configure loading UI state
        document.body.classList.add('generating');
        el.btnGenerate.disabled = true;
        el.generateBtnText.innerText = 'Connecting to ElevenLabs...';

        const payload = {
            text: text,
            voice: voice,
            title: title,
            stability: parseFloat(el.sliderStability.value) / 100,
            similarity_boost: parseFloat(el.sliderSimilarity.value) / 100,
            style: parseFloat(el.sliderStyle.value) / 100
        };

        const headers = {
            'Content-Type': 'application/json',
            ...getActiveKeyHeader()
        };

        fetch('/api/synthesize', {
            method: 'POST',
            headers: headers,
            body: JSON.stringify(payload)
        })
        .then(async res => {
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || 'Server Synthesis failed');
            }
            return data;
        })
        .then(data => {
            showToast(`"${data.title}" generated successfully!`, 'success');
            
            // Clear inputs
            el.textareaText.value = '';
            el.inputTitle.value = '';
            el.charCounter.innerText = '0 chars';
            el.creditsEstimator.innerText = 'Est. 0 credits';

            // Auto-play the created prayer file
            playAudio(data.audio_url, data.title, data.voice_name);
            
            // Refresh local library index
            loadLibrary();
        })
        .catch(err => {
            console.error('Synthesis request error:', err);
            showToast(`Generation Error: ${err.message}`, 'error');
        })
        .finally(() => {
            document.body.classList.remove('generating');
            el.btnGenerate.disabled = false;
            el.generateBtnText.innerText = 'Generate Audio File';
        });
    }

    // -------------------------------------------------------------------------
    // 7. BATCH SPEECH SYNTHESIS
    // -------------------------------------------------------------------------
    function handleFilesSelected(files) {
        const textFiles = Array.from(files).filter(f => f.name.endsWith('.txt'));
        
        if (textFiles.length === 0) {
            showToast('Please select valid .txt files.', 'error');
            return;
        }

        state.batchFiles = textFiles;
        el.selectedFilesCount.innerText = textFiles.length;
        el.selectedFilesList.innerHTML = '';

        textFiles.forEach((file, index) => {
            const li = document.createElement('li');
            li.innerHTML = `
                <div class="file-info-col">
                    <i class="fa-solid fa-file-lines"></i>
                    <span>${file.name}</span>
                </div>
                <div>
                    <span class="file-size">${(file.size / 1024).toFixed(1)} KB</span>
                    <button class="btn-remove-file" data-index="${index}"><i class="fa-solid fa-trash"></i></button>
                </div>
            `;
            el.selectedFilesList.appendChild(li);
        });

        // Add index removal listener
        el.selectedFilesList.querySelectorAll('.btn-remove-file').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const idx = parseInt(btn.getAttribute('data-index'));
                state.batchFiles.splice(idx, 1);
                handleFilesSelected(state.batchFiles); // re-trigger render
            });
        });

        el.selectedFilesContainer.classList.remove('hidden');
        el.btnBatchGenerate.disabled = textFiles.length === 0;
    }

    function logToBatchConsole(msg, type = 'info') {
        const line = document.createElement('div');
        line.className = `log-line ${type}`;
        
        const timestamp = new Date().toLocaleTimeString();
        line.innerText = `[${timestamp}] ${msg}`;
        
        // Remove placeholder if present
        const ph = el.batchLog.querySelector('.log-placeholder');
        if (ph) ph.remove();

        el.batchLog.appendChild(line);
        el.batchLog.scrollTop = el.batchLog.scrollHeight;
    }

    function handleBatchSynthesis() {
        if (state.batchFiles.length === 0) return;

        const voice = el.selectVoice.value;
        if (!voice) {
            showToast('Select a synthesis voice first.', 'error');
            return;
        }

        el.btnBatchGenerate.disabled = true;
        el.dropZone.style.pointerEvents = 'none';
        
        el.batchLog.innerHTML = '';
        logToBatchConsole(`Initializing Selah Batch Engine. Total files: ${state.batchFiles.length}...`, 'info');

        const formData = new FormData();
        state.batchFiles.forEach(file => {
            formData.append('files', file);
        });

        formData.append('voice', voice);
        formData.append('stability', parseFloat(el.sliderStability.value) / 100);
        formData.append('similarity_boost', parseFloat(el.sliderSimilarity.value) / 100);
        formData.append('style', parseFloat(el.sliderStyle.value) / 100);

        const headers = getActiveKeyHeader();

        logToBatchConsole('Sending files to local server backend. Synthesizing sequentially at ElevenLabs...', 'info');

        fetch('/api/upload-batch', {
            method: 'POST',
            headers: headers,
            body: formData
        })
        .then(async res => {
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.error || 'Server Batch Synthesis failed');
            }
            return data;
        })
        .then(data => {
            logToBatchConsole(`Batch processing complete! Successfully generated ${data.success_count} / ${data.total_files} files.`, 'success');
            logToBatchConsole(`Total characters processed: ${data.total_chars.toLocaleString()}`, 'success');

            data.results.forEach(res => {
                if (res.status === 'success') {
                    logToBatchConsole(`  ✓ Generated "${res.filename}" (${res.chars} chars)`, 'success');
                } else {
                    logToBatchConsole(`  ✗ Failed "${res.filename}": ${res.error}`, 'error');
                }
            });

            showToast(`Batch Done! ${data.success_count} audio files added.`, 'success');
            
            // Clear files
            state.batchFiles = [];
            el.selectedFilesContainer.classList.add('hidden');
            el.selectedFilesList.innerHTML = '';
            
            // Reload Library
            loadLibrary();
        })
        .catch(err => {
            console.error('Batch Synthesis request error:', err);
            logToBatchConsole(`CRITICAL BATCH FAILURE: ${err.message}`, 'error');
            showToast(`Batch synthesis failed: ${err.message}`, 'error');
        })
        .finally(() => {
            el.btnBatchGenerate.disabled = false;
            el.dropZone.style.pointerEvents = 'auto';
        });
    }

    // -------------------------------------------------------------------------
    // 8. SERENE LIBRARY QUERIES & RENDER
    // -------------------------------------------------------------------------
    function loadLibrary() {
        el.libraryLoading.classList.remove('hidden');
        el.libraryEmpty.classList.add('hidden');
        el.libraryGrid.classList.add('hidden');

        fetch('/api/library')
            .then(res => res.json())
            .then(data => {
                el.libraryLoading.classList.add('hidden');
                
                const prayers = data.prayers || [];
                if (prayers.length === 0) {
                    el.libraryEmpty.classList.remove('hidden');
                    return;
                }

                renderLibraryGrid(prayers);
            })
            .catch(err => {
                console.error('Error fetching static library database:', err);
                el.libraryLoading.classList.add('hidden');
                showToast('Failed to load prayer library files.', 'error');
            });
    }

    function renderLibraryGrid(prayers) {
        el.libraryGrid.innerHTML = '';
        el.libraryGrid.classList.remove('hidden');

        prayers.forEach(p => {
            const card = document.createElement('div');
            card.className = 'prayer-card';
            card.id = `card-${p.filename.replace('.', '_')}`;
            
            // If this item is currently playing, set active class
            if (state.activeAudioUrl === p.audio_url && !el.hiddenAudio.paused) {
                card.classList.add('playing');
            }

            card.innerHTML = `
                <div class="prayer-card-header">
                    <h3 class="prayer-card-title" title="${p.title}">${p.title}</h3>
                    <button class="btn-delete-card" data-file="${p.filename}" title="Delete Prayer">
                        <i class="fa-solid fa-trash-can"></i>
                    </button>
                </div>
                <div class="prayer-card-body">
                    <p class="prayer-card-snippet">${p.text || 'No description available.'}</p>
                    <div class="prayer-card-footer">
                        <div class="prayer-card-meta">
                            <span><i class="fa-solid fa-microphone"></i> ${p.voice_name}</span>
                            <span><i class="fa-solid fa-calendar-day"></i> ${p.date}</span>
                        </div>
                        <div class="prayer-card-actions">
                            <button class="card-action-btn btn-view-text" data-file="${p.filename}" title="Read Text">
                                <i class="fa-solid fa-book-open"></i>
                            </button>
                            <button class="card-action-btn btn-play-card" data-url="${p.audio_url}" data-title="${p.title}" data-voice="${p.voice_name}" title="Play Prayer">
                                <i class="fa-solid fa-play"></i>
                            </button>
                        </div>
                    </div>
                </div>
            `;
            el.libraryGrid.appendChild(card);
        });

        // Bind quick play listeners
        el.libraryGrid.querySelectorAll('.btn-play-card').forEach(btn => {
            btn.addEventListener('click', () => {
                const url = btn.getAttribute('data-url');
                const title = btn.getAttribute('data-title');
                const voice = btn.getAttribute('data-voice');
                
                // Toggle play state if clicking on active playing track
                if (state.activeAudioUrl === url) {
                    toggleAudioPlayback();
                } else {
                    playAudio(url, title, voice);
                }
            });
        });

        // Bind View full text listeners
        el.libraryGrid.querySelectorAll('.btn-view-text').forEach(btn => {
            btn.addEventListener('click', () => {
                const filename = btn.getAttribute('data-file');
                const card = btn.closest('.prayer-card');
                const title = card.querySelector('.prayer-card-title').innerText;
                const meta = card.querySelector('.prayer-card-meta').innerHTML;
                const fullText = card.querySelector('.prayer-card-snippet').innerText;
                const audioUrl = card.querySelector('.btn-play-card').getAttribute('data-url');

                state.activeAudioUrl = audioUrl;
                state.activeTrackTitle = title;
                state.activeVoiceName = card.querySelector('.prayer-card-meta span').innerText;

                el.modalPrayerTitle.innerText = title;
                el.modalPrayerMeta.innerHTML = meta;
                el.modalPrayerText.innerText = fullText;
                
                el.modalBtnDownload.setAttribute('href', audioUrl);
                
                el.prayerTextModal.classList.remove('hidden');
            });
        });

        // Bind delete card listeners
        el.libraryGrid.querySelectorAll('.btn-delete-card').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const file = btn.getAttribute('data-file');
                if (confirm(`Are you sure you want to delete "${file}"? This is permanent.`)) {
                    deletePrayer(file);
                }
            });
        });
    }

    function deletePrayer(filename) {
        fetch(`/api/library/${filename}`, {
            method: 'DELETE'
        })
        .then(res => res.json())
        .then(data => {
            if (data.success) {
                showToast('Deleted successfully.', 'success');
                
                // If the deleted track was active in the player, stop it and hide the bar
                if (state.activeAudioUrl.includes(filename)) {
                    el.hiddenAudio.pause();
                    el.floatingAudioPlayer.classList.add('hidden');
                }

                loadLibrary();
            } else {
                showToast(data.error || 'Failed to delete file.', 'error');
            }
        })
        .catch(err => {
            console.error('Delete request error:', err);
            showToast('Error trying to contact local server deletion API.', 'error');
        });
    }

    function filterLibraryCards() {
        const query = el.inputLibrarySearch.value.trim().toLowerCase();
        const cards = el.libraryGrid.querySelectorAll('.prayer-card');

        cards.forEach(card => {
            const title = card.querySelector('.prayer-card-title').innerText.toLowerCase();
            const text = card.querySelector('.prayer-card-snippet').innerText.toLowerCase();

            if (title.includes(query) || text.includes(query)) {
                card.style.display = 'flex';
            } else {
                card.style.display = 'none';
            }
        });
    }

    // -------------------------------------------------------------------------
    // 9. CUSTOM AUDIO PLAYER CONTROL PIPELINE
    // -------------------------------------------------------------------------
    function playAudio(url, title, voiceName) {
        state.activeAudioUrl = url;
        state.activeTrackTitle = title;
        state.activeVoiceName = voiceName;

        // Set card indicators
        document.querySelectorAll('.prayer-card').forEach(c => c.classList.remove('playing'));
        const activeCard = document.getElementById(`card-${Path_basename(url).replace('.', '_')}`);
        if (activeCard) activeCard.classList.add('playing');

        // Set HTML5 audio element
        el.hiddenAudio.src = url;
        
        // Reset playback speed selections
        const activeSpeedBtn = el.speedDropdown.querySelector('button.active');
        if (activeSpeedBtn) {
            el.hiddenAudio.playbackRate = parseFloat(activeSpeedBtn.getAttribute('data-speed'));
        }

        el.hiddenAudio.play()
            .then(() => {
                // Render controls inside active footer
                el.playerTrackTitle.innerText = title;
                el.playerTrackVoice.innerText = `${voiceName} Voice`;
                el.playerBtnPlay.innerHTML = '<i class="fa-solid fa-pause"></i>';
                el.playerBtnDownload.setAttribute('href', url);
                el.floatingAudioPlayer.classList.remove('hidden');
                
                // Play ambient loop
                if (el.selectAmbientSound.value) {
                    ambientAudio.play().catch(e => console.log("Ambient play failed:", e));
                }
            })
            .catch(err => {
                console.error('Audio playback initiation error:', err);
                showToast('Failed to play audio file.', 'error');
            });
    }

    function Path_basename(url) {
        return url.substring(url.lastIndexOf('/') + 1);
    }

    function toggleAudioPlayback() {
        if (!state.activeAudioUrl) return;

        if (el.hiddenAudio.paused) {
            el.hiddenAudio.play();
            el.playerBtnPlay.innerHTML = '<i class="fa-solid fa-pause"></i>';
            
            // Visual updates on card
            const activeCard = document.getElementById(`card-${Path_basename(state.activeAudioUrl).replace('.', '_')}`);
            if (activeCard) activeCard.classList.add('playing');
            
            // Sync ambient play
            if (el.selectAmbientSound.value) {
                ambientAudio.play().catch(e => console.log("Ambient play failed:", e));
            }
        } else {
            el.hiddenAudio.pause();
            el.playerBtnPlay.innerHTML = '<i class="fa-solid fa-play"></i>';
            document.querySelectorAll('.prayer-card').forEach(c => c.classList.remove('playing'));
            
            // Sync ambient pause
            ambientAudio.pause();
        }
    }

    function updatePlaybackProgress() {
        const cur = el.hiddenAudio.currentTime;
        const dur = el.hiddenAudio.duration || 0;
        
        if (dur > 0) {
            const pct = (cur / dur) * 100;
            el.playerProgressFill.style.width = `${pct}%`;
        }

        el.playerTimeCurrent.innerText = formatTime(cur);
    }

    function formatTime(secs) {
        if (isNaN(secs)) return '0:00';
        const m = Math.floor(secs / 60);
        const s = Math.floor(secs % 60);
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    }

    // -------------------------------------------------------------------------
    // 10. TOAST NOTIFICATION ENGINE
    // -------------------------------------------------------------------------
    function showToast(msg, type = 'info') {
        const container = getOrCreateToastContainer();
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        const icons = {
            'success': 'fa-circle-check',
            'error': 'fa-circle-exclamation',
            'info': 'fa-circle-info'
        };

        toast.innerHTML = `
            <i class="fa-solid ${icons[type]}"></i>
            <span>${msg}</span>
        `;
        container.appendChild(toast);

        // Slide-in animation triggered immediately
        setTimeout(() => toast.classList.add('show'), 10);

        // Slide-out and remove
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, 3500);
    }

    function getOrCreateToastContainer() {
        let container = document.getElementById('toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toast-container';
            container.className = 'toast-container';
            document.body.appendChild(container);
        }
        return container;
    }

    // Initialize Page
    init();
});
