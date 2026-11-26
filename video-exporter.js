// =========================================================================
// WEBSITE-TO-VIDEO EXPORTER (Client-Side HD Canvas Renderer + Live Recorder)
// =========================================================================
(function () {
    'use strict';

    const state = {
        isRendering: false,
        cancelRequested: false,
        rafId: null,
        recorder: null,
        audioCtx: null,
        audioSource: null,
        audioElFallback: null,
        offscreenVideo: null,
        liveStream: null,
        liveScrollTimer: null,
        resultUrl: null,
        resultBlob: null,
        resultExt: 'mp4',
        wasBgMusicPlaying: false
    };

    // ---------------------------------------------------------
    // 1. UTILITAS DOM & TEKS
    // ---------------------------------------------------------
    function cleanHtmlText(raw) {
        if (!raw) return '';
        const tmp = document.createElement('div');
        tmp.innerHTML = raw.replace(/<br\s*\/?>/gi, '\n');
        return (tmp.textContent || tmp.innerText || '')
            .replace(/[ \t]+/g, ' ')
            .replace(/\n\s+/g, '\n')
            .replace(/\s+\n/g, '\n')
            .trim();
    }

    function getTypingOrText(el) {
        if (!el) return '';
        const saved = el.getAttribute('data-teks');
        return cleanHtmlText(saved !== null && saved !== '' ? saved : el.innerHTML);
    }

    function collectWebsiteContent() {
        const slides = document.querySelectorAll('#main-content > section.slide');
        const slide1 = slides[0];
        const closingSlide = slides[slides.length - 1];

        // Slide 1: Intro
        let introTitle = 'Happy Birthday,\nMy Everything';
        let recipientName = '';
        let introPhotoSrc = '';
        const introParagraphs = [];

        if (slide1) {
            const h1 = slide1.querySelector('h1');
            if (h1) introTitle = cleanHtmlText(h1.innerHTML);
            const nameEl = slide1.querySelector('p.aesthetic-font');
            if (nameEl) recipientName = cleanHtmlText(nameEl.innerHTML);
            const photoEl = slide1.querySelector('img.birthday-photo');
            if (photoEl) introPhotoSrc = photoEl.getAttribute('src') || photoEl.src;
            slide1.querySelectorAll('.typing-text').forEach(p => {
                const txt = getTypingOrText(p);
                if (txt) introParagraphs.push(txt);
            });
        }

        // Slide 2: A Letter For You
        const letterTitleEl = document.querySelector('#bottle-letter-wrapper .letter-title');
        const letterTitle = letterTitleEl ? cleanHtmlText(letterTitleEl.innerHTML) : 'A letter for you.';
        const letterParagraphs = [];
        let letterSignature = '';
        document.querySelectorAll('#bottle-letter-wrapper .letter-paragraph').forEach(p => {
            const txt = cleanHtmlText(p.innerHTML);
            if (!txt) return;
            if (p.classList.contains('letter-signature')) {
                letterSignature = txt;
            } else {
                letterParagraphs.push(txt);
            }
        });

        // Slide 3: Video Call Memories (Gallery)
        const gallerySection = document.querySelector('.gallery-scroll')?.closest('section');
        let galleryTitleLine1 = 'Video Call';
        let galleryTitleLine2 = 'Memories';
        if (gallerySection) {
            const spans = gallerySection.querySelectorAll('h2 span');
            if (spans.length >= 2) {
                galleryTitleLine1 = cleanHtmlText(spans[0].innerHTML);
                galleryTitleLine2 = cleanHtmlText(spans[1].innerHTML);
            } else {
                const h2 = gallerySection.querySelector('h2');
                if (h2) {
                    galleryTitleLine1 = cleanHtmlText(h2.innerHTML);
                    galleryTitleLine2 = '';
                }
            }
        }
        const galleryImages = [];
        document.querySelectorAll('.gallery-scroll .scratch-card img').forEach(img => {
            const src = img.getAttribute('src') || img.src;
            if (src) galleryImages.push(src);
        });

        // Slide 4: Video Memory
        const videoQuoteEl = document.querySelector('#video-memories-section .video-section-caption');
        const videoCardCapEl = document.querySelector('#video-memories-section .video-card-caption');
        const videoCardBadgeEl = document.querySelector('#video-memories-section .video-card-badge');
        const memoryVideoEl = document.getElementById('memory-video-1');
        const videoSectionQuote = videoQuoteEl ? cleanHtmlText(videoQuoteEl.innerHTML) : '';
        const videoCardCaption = videoCardCapEl ? cleanHtmlText(videoCardCapEl.innerHTML) : '';
        const videoCardBadge = videoCardBadgeEl ? cleanHtmlText(videoCardBadgeEl.innerHTML) : '';
        const memoryVideoSrc = memoryVideoEl ? (memoryVideoEl.getAttribute('src') || memoryVideoEl.currentSrc) : '';

        // Slide 5: Polaroids
        const polaroids = [];
        document.querySelectorAll('.polaroid-grid .polaroid').forEach(card => {
            const img = card.querySelector('img');
            const cap = card.querySelector('.caption');
            if (img) {
                polaroids.push({
                    src: img.getAttribute('src') || img.src,
                    caption: cap ? cleanHtmlText(cap.innerHTML) : ''
                });
            }
        });

        // Slide 6: Closing Wish
        let closingTitle = 'You Are My Universe';
        const closingParagraphs = [];
        let senderPrefix = 'Dari orang yang paling bersyukur memilikimu,';
        let senderName = '';
        if (closingSlide) {
            const h1 = closingSlide.querySelector('h1');
            if (h1) closingTitle = cleanHtmlText(h1.innerHTML);
            closingSlide.querySelectorAll('.typing-text').forEach(p => {
                const txt = getTypingOrText(p);
                if (txt) closingParagraphs.push(txt);
            });
            const senderEl = closingSlide.querySelector('.sender-name');
            if (senderEl) {
                senderName = cleanHtmlText(senderEl.innerHTML);
                const prev = senderEl.previousElementSibling;
                if (prev && prev.tagName === 'P') {
                    senderPrefix = cleanHtmlText(prev.innerHTML);
                }
            }
        }

        // Candle Digits (e.g. "27")
        const candlesRow = document.querySelector('.candles-row');
        const ariaLabel = candlesRow ? (candlesRow.getAttribute('aria-label') || '') : '';
        const digitMatch = ariaLabel.match(/\d+/);
        const candleDigits = digitMatch ? digitMatch[0] : '27';

        return {
            introTitle,
            recipientName,
            introPhotoSrc,
            introParagraphs,
            letterTitle,
            letterParagraphs,
            letterSignature,
            galleryTitleLine1,
            galleryTitleLine2,
            galleryImages,
            videoSectionQuote,
            videoCardCaption,
            videoCardBadge,
            memoryVideoSrc,
            polaroids,
            closingTitle,
            closingParagraphs,
            senderPrefix,
            senderName,
            candleDigits
        };
    }

    function getPlaylistEntries() {
        if (typeof PLAYLIST !== 'undefined' && Array.isArray(PLAYLIST) && PLAYLIST.length > 0) {
            return PLAYLIST;
        }
        return [
            {
                title: 'Shape of My Heart',
                artist: 'Backstreet Boys',
                src: 'audio/Shape of My Heart.mp3'
            }
        ];
    }

    function loadImage(src) {
        return new Promise(resolve => {
            if (!src) return resolve(null);
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => resolve(img);
            img.onerror = () => {
                // Retry without crossOrigin for same-origin static files
                const img2 = new Image();
                img2.onload = () => resolve(img2);
                img2.onerror = () => resolve(null);
                img2.src = src;
            };
            img.src = src;
        });
    }

    function loadOffscreenVideo(src) {
        return new Promise(resolve => {
            if (!src) return resolve(null);
            const v = document.createElement('video');
            v.muted = true;
            v.loop = true;
            v.playsInline = true;
            v.setAttribute('playsinline', '');
            v.setAttribute('webkit-playsinline', '');
            v.preload = 'auto';
            v.src = src;

            let settled = false;
            const finish = (result) => {
                if (settled) return;
                settled = true;
                resolve(result);
            };
            v.addEventListener('loadeddata', () => finish(v), { once: true });
            v.addEventListener('error', () => finish(null), { once: true });
            setTimeout(() => finish(v.readyState >= 2 ? v : null), 4500);
            v.load();
        });
    }

    // ---------------------------------------------------------
    // 2. CANVAS DRAWING HELPERS
    // ---------------------------------------------------------
    function easeOutCubic(x) {
        return 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
    }

    function easeInOutSine(x) {
        const c = Math.max(0, Math.min(1, x));
        return -(Math.cos(Math.PI * c) - 1) / 2;
    }

    function clamp01(x) {
        return Math.max(0, Math.min(1, x));
    }

    function drawRoundedRectPath(ctx, x, y, w, h, r) {
        const radius = Math.min(r, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.arcTo(x + w, y, x + w, y + h, radius);
        ctx.arcTo(x + w, y + h, x, y + h, radius);
        ctx.arcTo(x, y + h, x, y, radius);
        ctx.arcTo(x, y, x + w, y, radius);
        ctx.closePath();
    }

    function drawGlassPanel(ctx, x, y, w, h, r = 24) {
        ctx.save();
        drawRoundedRectPath(ctx, x, y, w, h, r);
        const grad = ctx.createLinearGradient(x, y, x + w, y + h);
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.11)');
        grad.addColorStop(0.5, 'rgba(34, 18, 68, 0.45)');
        grad.addColorStop(1, 'rgba(255, 182, 193, 0.10)');
        ctx.fillStyle = grad;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
        ctx.shadowBlur = 28;
        ctx.shadowOffsetY = 10;
        ctx.fill();

        ctx.shadowColor = 'transparent';
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = 'rgba(255, 215, 230, 0.30)';
        ctx.stroke();
        ctx.restore();
    }

    function drawImageCover(ctx, media, x, y, w, h, radius = 16, zoom = 1) {
        if (!media) return;
        const mw = media.videoWidth || media.naturalWidth || media.width;
        const mh = media.videoHeight || media.naturalHeight || media.height;
        if (!mw || !mh) return;

        ctx.save();
        drawRoundedRectPath(ctx, x, y, w, h, radius);
        ctx.clip();

        const boxRatio = w / h;
        const mediaRatio = mw / mh;
        let dw, dh;
        if (mediaRatio > boxRatio) {
            dh = h * zoom;
            dw = dh * mediaRatio;
        } else {
            dw = w * zoom;
            dh = dw / mediaRatio;
        }
        const dx = x + (w - dw) / 2;
        const dy = y + (h - dh) / 2;
        ctx.drawImage(media, dx, dy, dw, dh);
        ctx.restore();
    }

    function drawImageContain(ctx, media, x, y, w, h, radius = 16) {
        if (!media) return;
        const mw = media.videoWidth || media.naturalWidth || media.width;
        const mh = media.videoHeight || media.naturalHeight || media.height;
        if (!mw || !mh) return;

        ctx.save();
        drawRoundedRectPath(ctx, x, y, w, h, radius);
        ctx.clip();

        const boxRatio = w / h;
        const mediaRatio = mw / mh;
        let dw, dh;
        if (mediaRatio > boxRatio) {
            dw = w;
            dh = dw / mediaRatio;
        } else {
            dh = h;
            dw = dh * mediaRatio;
        }
        const dx = x + (w - dw) / 2;
        const dy = y + (h - dh) / 2;
        ctx.drawImage(media, dx, dy, dw, dh);
        ctx.restore();
    }

    function wrapTextLines(ctx, text, maxWidth) {
        if (!text) return [];
        const result = [];
        const rawParagraphs = text.split('\n');
        rawParagraphs.forEach(para => {
            const words = para.trim().split(/\s+/).filter(Boolean);
            if (words.length === 0) {
                result.push('');
                return;
            }
            let current = words[0];
            for (let i = 1; i < words.length; i++) {
                const candidate = current + ' ' + words[i];
                if (ctx.measureText(candidate).width <= maxWidth) {
                    current = candidate;
                } else {
                    result.push(current);
                    current = words[i];
                }
            }
            result.push(current);
        });
        return result;
    }

    function createStarfield(count = 115) {
        const stars = [];
        for (let i = 0; i < count; i++) {
            stars.push({
                x: Math.random(),
                y: Math.random(),
                r: 0.7 + Math.random() * 1.9,
                speed: 1.2 + Math.random() * 2.6,
                phase: Math.random() * Math.PI * 2,
                tint: Math.random() > 0.75 ? '#ffd6e5' : (Math.random() > 0.5 ? '#fff6db' : '#ffffff')
            });
        }
        return stars;
    }

    function createFloatingParticles(count = 18) {
        const items = [];
        for (let i = 0; i < count; i++) {
            items.push({
                x: Math.random(),
                y: Math.random(),
                speed: 0.018 + Math.random() * 0.025,
                sway: 0.012 + Math.random() * 0.02,
                phase: Math.random() * Math.PI * 2,
                size: 10 + Math.random() * 16,
                type: i % 3 === 0 ? 'heart' : 'bokeh',
                alpha: 0.14 + Math.random() * 0.22
            });
        }
        return items;
    }

    function createConfettiParticles(count = 95) {
        const palette = ['#ffb6c1', '#ffd700', '#ff7eb3', '#fff5e1', '#a6d8ff', '#d8a26d', '#c9a0ff', '#ff9472'];
        const list = [];
        for (let i = 0; i < count; i++) {
            const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
            const speed = 220 + Math.random() * 520;
            list.push({
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 120,
                w: 7 + Math.random() * 8,
                h: 4 + Math.random() * 5,
                rot: Math.random() * Math.PI * 2,
                vrot: (Math.random() - 0.5) * 10,
                color: palette[i % palette.length]
            });
        }
        return list;
    }

    function drawCosmicBackground(ctx, W, H, t, stars, particles) {
        // Deep night galaxy gradient
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#020111');
        bg.addColorStop(0.5, '#1d0f46');
        bg.addColorStop(1, '#04021e');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Soft glowing nebula clouds
        const neb1 = ctx.createRadialGradient(W * 0.25, H * 0.28, 10, W * 0.25, H * 0.28, Math.max(W, H) * 0.55);
        neb1.addColorStop(0, 'rgba(255, 145, 190, 0.12)');
        neb1.addColorStop(1, 'rgba(255, 145, 190, 0)');
        ctx.fillStyle = neb1;
        ctx.fillRect(0, 0, W, H);

        const neb2 = ctx.createRadialGradient(W * 0.78, H * 0.72, 10, W * 0.78, H * 0.72, Math.max(W, H) * 0.52);
        neb2.addColorStop(0, 'rgba(130, 90, 230, 0.14)');
        neb2.addColorStop(1, 'rgba(130, 90, 230, 0)');
        ctx.fillStyle = neb2;
        ctx.fillRect(0, 0, W, H);

        // Twinkling stars
        for (let i = 0; i < stars.length; i++) {
            const s = stars[i];
            const alpha = 0.2 + 0.8 * Math.abs(Math.sin(t * s.speed + s.phase));
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = s.tint;
            ctx.beginPath();
            ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // Floating bokeh & subtle hearts
        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            const py = ((p.y - t * p.speed) % 1.15 + 1.15) % 1.15 - 0.08;
            const px = p.x + Math.sin(t * 0.9 + p.phase) * p.sway;
            ctx.save();
            ctx.globalAlpha = p.alpha;
            if (p.type === 'heart') {
                ctx.fillStyle = '#ffb6c1';
                ctx.font = `${Math.round(p.size)}px Outfit, sans-serif`;
                ctx.textAlign = 'center';
                ctx.fillText('♡', px * W, py * H);
            } else {
                const g = ctx.createRadialGradient(px * W, py * H, 0, px * W, py * H, p.size);
                g.addColorStop(0, 'rgba(255, 200, 220, 0.75)');
                g.addColorStop(1, 'rgba(255, 200, 220, 0)');
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.arc(px * W, py * H, p.size, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }
    }

    // ---------------------------------------------------------
    // 3. SCENE RENDERERS (7 SCENES)
    // ---------------------------------------------------------

    // SCENE 1: Happy Birthday Intro + Foto Pacar
    function drawSceneIntro(ctx, W, H, p, t, data, assets) {
        const isPortrait = H > W;
        const enter = easeOutCubic(clamp01(p * 3.2));
        const floatY = Math.sin(t * 2.2) * 8;

        ctx.save();
        ctx.translate(0, (1 - enter) * 28);

        if (isPortrait) {
            const gx = 44, gy = 115, gw = W - 88, gh = H - 230;
            drawGlassPanel(ctx, gx, gy, gw, gh, 28);

            // Title lines
            const titleLines = data.introTitle.split('\n');
            ctx.textAlign = 'center';
            ctx.fillStyle = '#ffb6c1';
            ctx.shadowColor = 'rgba(255, 182, 193, 0.55)';
            ctx.shadowBlur = 16;
            ctx.font = '600 66px Caveat, cursive';
            let curY = gy + 92;
            titleLines.forEach(line => {
                ctx.fillText(line, W / 2, curY);
                curY += 64;
            });

            // Recipient name
            if (data.recipientName) {
                ctx.shadowBlur = 8;
                ctx.fillStyle = '#ffffff';
                ctx.font = '600 34px Caveat, cursive';
                ctx.fillText(data.recipientName, W / 2, curY + 4);
                curY += 42;
            }

            // Birthday photo
            const photoW = 310, photoH = 370;
            const px = (W - photoW) / 2;
            const py = curY + 12 + floatY;
            if (assets.introPhoto) {
                ctx.save();
                ctx.shadowColor = 'rgba(255, 182, 193, 0.45)';
                ctx.shadowBlur = 24;
                drawImageContain(ctx, assets.introPhoto, px, py, photoW, photoH, 20);
                ctx.restore();
            }

            // Intro text
            ctx.shadowColor = 'transparent';
            ctx.fillStyle = '#f8f0f6';
            ctx.font = '400 22px Outfit, sans-serif';
            let textY = curY + photoH + 54;
            const textAlpha = easeOutCubic(clamp01((p - 0.14) * 3));
            ctx.globalAlpha *= textAlpha;
            data.introParagraphs.forEach(para => {
                const lines = wrapTextLines(ctx, para, gw - 72);
                lines.forEach(line => {
                    if (textY < gy + gh - 70) {
                        ctx.fillText(line, W / 2, textY);
                        textY += 32;
                    }
                });
                textY += 14;
            });

            // Pulsing heart
            const pulse = 1 + 0.16 * Math.sin(t * 4);
            ctx.save();
            ctx.translate(W / 2, gy + gh - 38);
            ctx.scale(pulse, pulse);
            ctx.font = '32px Outfit, sans-serif';
            ctx.fillText('🤍', 0, 10);
            ctx.restore();
        } else {
            // 16:9 Landscape
            const gx = 78, gy = 66, gw = W - 156, gh = H - 132;
            drawGlassPanel(ctx, gx, gy, gw, gh, 28);

            // Left: Photo
            const photoW = 330, photoH = 440;
            if (assets.introPhoto) {
                ctx.save();
                ctx.shadowColor = 'rgba(255, 182, 193, 0.45)';
                ctx.shadowBlur = 24;
                drawImageContain(ctx, assets.introPhoto, gx + 48, gy + (gh - photoH) / 2 + floatY, photoW, photoH, 20);
                ctx.restore();
            }

            // Right: Text
            const rx = gx + 430;
            const rw = gw - 475;
            const rcx = rx + rw / 2;

            ctx.textAlign = 'center';
            ctx.fillStyle = '#ffb6c1';
            ctx.shadowColor = 'rgba(255, 182, 193, 0.55)';
            ctx.shadowBlur = 14;
            ctx.font = '600 58px Caveat, cursive';
            let curY = gy + 115;
            data.introTitle.split('\n').forEach(line => {
                ctx.fillText(line, rcx, curY);
                curY += 56;
            });

            if (data.recipientName) {
                ctx.fillStyle = '#ffffff';
                ctx.font = '600 32px Caveat, cursive';
                ctx.fillText(data.recipientName, rcx, curY + 4);
                curY += 46;
            }

            ctx.shadowColor = 'transparent';
            ctx.fillStyle = '#f8f0f6';
            ctx.font = '400 21px Outfit, sans-serif';
            data.introParagraphs.forEach(para => {
                const lines = wrapTextLines(ctx, para, rw - 24);
                lines.forEach(line => {
                    if (curY < gy + gh - 75) {
                        ctx.fillText(line, rcx, curY);
                        curY += 31;
                    }
                });
                curY += 12;
            });

            const pulse = 1 + 0.16 * Math.sin(t * 4);
            ctx.save();
            ctx.translate(rcx, gy + gh - 46);
            ctx.scale(pulse, pulse);
            ctx.font = '30px Outfit, sans-serif';
            ctx.fillText('🤍', 0, 10);
            ctx.restore();
        }

        ctx.restore();
    }

    // SCENE 2: A Letter For You (Scrolling Parchment Sheet)
    function drawSceneLetter(ctx, W, H, p, t, data) {
        const isPortrait = H > W;
        const enter = easeOutCubic(clamp01(p * 4));
        const px = isPortrait ? 46 : 165;
        const py = isPortrait ? 95 : 52;
        const pw = W - px * 2;
        const ph = H - py * 2;

        ctx.save();
        ctx.translate(0, (1 - enter) * 32);

        // Warm parchment sheet
        drawRoundedRectPath(ctx, px, py, pw, ph, 14);
        const paperGrad = ctx.createLinearGradient(px, py, px + pw, py + ph);
        paperGrad.addColorStop(0, '#fcf6ea');
        paperGrad.addColorStop(0.55, '#f5ead6');
        paperGrad.addColorStop(1, '#ead8bc');
        ctx.fillStyle = paperGrad;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = 32;
        ctx.shadowOffsetY = 12;
        ctx.fill();

        // Inner vintage double border
        ctx.shadowColor = 'transparent';
        drawRoundedRectPath(ctx, px + 14, py + 14, pw - 28, ph - 28, 8);
        ctx.strokeStyle = 'rgba(170, 118, 106, 0.42)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Wax Seal at top
        const sealX = W / 2;
        const sealY = py + 52;
        const sealGrad = ctx.createRadialGradient(sealX - 6, sealY - 6, 3, sealX, sealY, 24);
        sealGrad.addColorStop(0, '#df8c9d');
        sealGrad.addColorStop(0.6, '#b85a6f');
        sealGrad.addColorStop(1, '#843849');
        ctx.fillStyle = sealGrad;
        ctx.beginPath();
        ctx.arc(sealX, sealY, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 232, 237, 0.45)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(sealX, sealY, 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255, 236, 240, 0.9)';
        ctx.font = '16px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('♥', sealX, sealY + 6);

        // Title
        ctx.fillStyle = '#5a3836';
        ctx.font = `italic 500 ${isPortrait ? 38 : 34}px Lora, serif`;
        ctx.textAlign = 'center';
        ctx.fillText(data.letterTitle, W / 2, py + 114);

        // Scrollable text viewport
        const clipX = px + 36;
        const clipY = py + 136;
        const clipW = pw - 72;
        const clipH = ph - 174;
        const fontSize = isPortrait ? 22 : 21;
        const lineHeight = isPortrait ? 35 : 32;

        ctx.font = `400 ${fontSize}px Lora, serif`;
        const blocks = [];
        let totalHeight = 0;

        data.letterParagraphs.forEach(para => {
            const lines = wrapTextLines(ctx, para, clipW - 10);
            blocks.push({ type: 'body', lines });
            totalHeight += lines.length * lineHeight + 22;
        });

        if (data.letterSignature) {
            ctx.font = `italic 500 ${fontSize}px Lora, serif`;
            const sigLines = wrapTextLines(ctx, data.letterSignature, clipW - 10);
            blocks.push({ type: 'sig', lines: sigLines });
            totalHeight += sigLines.length * lineHeight + 24;
        }

        const maxScroll = Math.max(0, totalHeight - clipH + 24);
        const scrollProgress = easeInOutSine(clamp01((p - 0.1) / 0.8));
        const scrollOffset = maxScroll * scrollProgress;

        ctx.save();
        ctx.beginPath();
        ctx.rect(clipX - 4, clipY, clipW + 8, clipH);
        ctx.clip();

        let yCursor = clipY + 28 - scrollOffset;
        blocks.forEach(block => {
            if (block.type === 'sig') {
                ctx.font = `italic 500 ${fontSize}px Lora, serif`;
                ctx.fillStyle = '#8b4d5a';
                ctx.textAlign = 'right';
                block.lines.forEach(line => {
                    ctx.fillText(line, clipX + clipW - 4, yCursor);
                    yCursor += lineHeight;
                });
            } else {
                ctx.font = `400 ${fontSize}px Lora, serif`;
                ctx.fillStyle = '#3f2a27';
                ctx.textAlign = 'left';
                block.lines.forEach(line => {
                    ctx.fillText(line, clipX, yCursor);
                    yCursor += lineHeight;
                });
                yCursor += 22;
            }
        });
        ctx.restore();

        // Top & bottom soft parchment fade masks
        const topFade = ctx.createLinearGradient(0, clipY, 0, clipY + 28);
        topFade.addColorStop(0, 'rgba(247, 238, 220, 0.96)');
        topFade.addColorStop(1, 'rgba(247, 238, 220, 0)');
        ctx.fillStyle = topFade;
        ctx.fillRect(clipX - 4, clipY, clipW + 8, 28);

        const botFade = ctx.createLinearGradient(0, clipY + clipH - 34, 0, clipY + clipH);
        botFade.addColorStop(0, 'rgba(238, 222, 196, 0)');
        botFade.addColorStop(1, 'rgba(238, 222, 196, 0.96)');
        ctx.fillStyle = botFade;
        ctx.fillRect(clipX - 4, clipY + clipH - 34, clipW + 8, 34);

        ctx.restore();
    }

    // SCENE 3: Video Call Memories (9:16 Carousel Showcase)
    function drawSceneMemories(ctx, W, H, p, t, data, assets) {
        const isPortrait = H > W;
        const imgs = assets.galleryImages.filter(Boolean);

        // Header
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffb6c1';
        ctx.shadowColor = 'rgba(255, 182, 193, 0.5)';
        ctx.shadowBlur = 16;
        ctx.font = `600 ${isPortrait ? 76 : 62}px Caveat, cursive`;
        ctx.fillText(data.galleryTitleLine1, W / 2, isPortrait ? 132 : 84);

        if (data.galleryTitleLine2) {
            ctx.fillStyle = '#ffffff';
            ctx.font = `600 ${isPortrait ? 48 : 38}px Caveat, cursive`;
            ctx.fillText(data.galleryTitleLine2, W / 2 + 44, isPortrait ? 182 : 124);
        }
        ctx.restore();

        if (imgs.length === 0) return;

        const cardW = isPortrait ? 380 : 254;
        const cardH = Math.round(cardW * (16 / 9)); // exact 9:16
        const gap = isPortrait ? 44 : 32;
        const step = cardW + gap;
        const centerY = isPortrait ? (H / 2 + 48) : (H / 2 + 42);

        // Smooth glide across all photos
        const glide = easeInOutSine(clamp01((p - 0.05) / 0.9));
        const activePos = glide * (imgs.length - 1);

        // Draw cards sorted so center card renders on top
        const order = imgs.map((img, i) => ({ img, i, dist: Math.abs(i - activePos) }))
            .sort((a, b) => b.dist - a.dist);

        order.forEach(({ img, i, dist }) => {
            const offset = (i - activePos) * step;
            const cx = W / 2 + offset;
            if (cx + cardW < -60 || cx - cardW > W + 60) return;

            const scale = Math.max(0.84, 1.02 - dist * 0.12);
            const alpha = Math.max(0.38, 1 - dist * 0.35);
            const bob = Math.sin(t * 2 + i * 1.1) * 7;

            ctx.save();
            ctx.translate(cx, centerY + bob);
            ctx.scale(scale, scale);
            ctx.globalAlpha *= alpha;

            // Card shadow & glowing frame
            drawRoundedRectPath(ctx, -cardW / 2 - 6, -cardH / 2 - 6, cardW + 12, cardH + 12, 22);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
            ctx.shadowColor = dist < 0.5 ? 'rgba(255, 182, 193, 0.55)' : 'rgba(0, 0, 0, 0.6)';
            ctx.shadowBlur = dist < 0.5 ? 28 : 18;
            ctx.fill();

            ctx.shadowColor = 'transparent';
            drawImageCover(ctx, img, -cardW / 2, -cardH / 2, cardW, cardH, 16, 1.03);

            drawRoundedRectPath(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 16);
            ctx.lineWidth = dist < 0.5 ? 2.6 : 1.5;
            ctx.strokeStyle = dist < 0.5 ? 'rgba(255, 198, 214, 0.85)' : 'rgba(255, 255, 255, 0.35)';
            ctx.stroke();

            ctx.restore();
        });

        // Indicator dots
        const dotY = isPortrait ? H - 105 : H - 36;
        const dotSpacing = 20;
        const startX = W / 2 - ((imgs.length - 1) * dotSpacing) / 2;
        for (let i = 0; i < imgs.length; i++) {
            const isNear = Math.round(activePos) === i;
            ctx.save();
            ctx.fillStyle = isNear ? '#ffb6c1' : 'rgba(255, 255, 255, 0.3)';
            ctx.beginPath();
            ctx.arc(startX + i * dotSpacing, dotY, isNear ? 5.5 : 3.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    // SCENE 4: Sweet Video Memory (Live Video Frame + Romantic Quote)
    function drawSceneVideo(ctx, W, H, p, t, data, assets) {
        const isPortrait = H > W;
        const enter = easeOutCubic(clamp01(p * 3.5));
        const media = (assets.memoryVideo && assets.memoryVideo.readyState >= 2)
            ? assets.memoryVideo
            : (assets.galleryImages.find(Boolean) || null);

        ctx.save();
        ctx.translate(0, (1 - enter) * 24);

        if (isPortrait) {
            // Top Quote Box
            const qx = 46, qy = 76, qw = W - 92, qh = 186;
            drawGlassPanel(ctx, qx, qy, qw, qh, 20);

            ctx.fillStyle = '#fff0f5';
            ctx.font = 'italic 400 20px Lora, serif';
            ctx.textAlign = 'center';
            const qLines = wrapTextLines(ctx, data.videoSectionQuote, qw - 48);
            const qTotalH = qLines.length * 30;
            let qCursor = qy + (qh - qTotalH) / 2 + 20;
            qLines.forEach(line => {
                ctx.fillText(line, W / 2, qCursor);
                qCursor += 30;
            });

            // Video Card (9:16)
            const vidW = 446, vidH = Math.round(vidW * (16 / 9)); // 446 x 793
            const cardW = vidW + 30;
            const cardH = vidH + 74;
            const cx = (W - cardW) / 2;
            const cy = qy + qh + 36 + Math.sin(t * 1.8) * 6;

            drawGlassPanel(ctx, cx, cy, cardW, cardH, 24);

            // Header caption & badge
            let badgeReserved = 20;
            if (data.videoCardBadge) {
                ctx.font = '600 13px Outfit, sans-serif';
                const bw = ctx.measureText(data.videoCardBadge).width + 22;
                const bx = cx + cardW - bw - 16;
                const by = cy + 16;
                badgeReserved = bw + 26;
                drawRoundedRectPath(ctx, bx, by, bw, 28, 14);
                ctx.fillStyle = 'rgba(255, 182, 193, 0.22)';
                ctx.fill();
                ctx.strokeStyle = 'rgba(255, 182, 193, 0.5)';
                ctx.lineWidth = 1;
                ctx.stroke();
                ctx.fillStyle = '#ffb6c1';
                ctx.textAlign = 'center';
                ctx.fillText(data.videoCardBadge, bx + bw / 2, by + 19);
            }

            ctx.textAlign = 'left';
            ctx.fillStyle = '#ffe4ec';
            ctx.font = '600 24px Caveat, cursive';
            ctx.fillText(data.videoCardCaption || '♡ Sweet Memory', cx + 18, cy + 38, cardW - badgeReserved - 24);

            // Video media frame
            drawImageCover(ctx, media, cx + 15, cy + 56, vidW, vidH, 16, 1);
            drawRoundedRectPath(ctx, cx + 15, cy + 56, vidW, vidH, 16);
            ctx.strokeStyle = 'rgba(255, 182, 193, 0.45)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
        } else {
            // 16:9 Landscape: Quote on left, 9:16 Video Card on right
            const qx = 80, qy = 175, qw = 590, qh = 340;
            drawGlassPanel(ctx, qx, qy, qw, qh, 24);

            ctx.textAlign = 'center';
            ctx.fillStyle = '#ffb6c1';
            ctx.font = '600 44px Caveat, cursive';
            ctx.fillText(data.videoCardCaption || '♡ Sweet Memory', qx + qw / 2, qy + 72);

            ctx.fillStyle = '#fff0f5';
            ctx.font = 'italic 400 22px Lora, serif';
            const qLines = wrapTextLines(ctx, data.videoSectionQuote, qw - 64);
            let qCursor = qy + 135;
            qLines.forEach(line => {
                ctx.fillText(line, qx + qw / 2, qCursor);
                qCursor += 34;
            });

            if (data.videoCardBadge) {
                ctx.font = '600 15px Outfit, sans-serif';
                const bw = ctx.measureText(data.videoCardBadge).width + 28;
                const bx = qx + (qw - bw) / 2;
                const by = qy + qh - 56;
                drawRoundedRectPath(ctx, bx, by, bw, 32, 16);
                ctx.fillStyle = 'rgba(255, 182, 193, 0.22)';
                ctx.fill();
                ctx.strokeStyle = 'rgba(255, 182, 193, 0.5)';
                ctx.lineWidth = 1;
                ctx.stroke();
                ctx.fillStyle = '#ffb6c1';
                ctx.fillText(data.videoCardBadge, bx + bw / 2, by + 21);
            }

            // Right: 9:16 Video Card
            const vidW = 315, vidH = 560;
            const cardW = vidW + 26, cardH = vidH + 26;
            const vx = W - cardW - 140;
            const vy = (H - cardH) / 2 + Math.sin(t * 1.8) * 6;
            drawGlassPanel(ctx, vx, vy, cardW, cardH, 24);
            drawImageCover(ctx, media, vx + 13, vy + 13, vidW, vidH, 16, 1);
        }

        ctx.restore();
    }

    // SCENE 5: Polaroid Grid ("You Are My Mine")
    function drawScenePolaroids(ctx, W, H, p, t, data, assets) {
        const isPortrait = H > W;
        const count = Math.min(4, assets.polaroids.length);

        // Header
        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffb6c1';
        ctx.shadowColor = 'rgba(255, 182, 193, 0.5)';
        ctx.shadowBlur = 16;
        ctx.font = `600 ${isPortrait ? 68 : 58}px Caveat, cursive`;
        ctx.fillText('Every Moment With You ✨', W / 2, isPortrait ? 135 : 92);
        ctx.restore();

        const tilts = [-0.055, 0.048, 0.042, -0.05];

        for (let i = 0; i < count; i++) {
            const item = assets.polaroids[i];
            const delay = i * 0.11;
            const itemP = easeOutCubic(clamp01((p - delay) * 3.2));
            if (itemP <= 0.01) continue;

            let cx, cy, cardW, cardH;
            if (isPortrait) {
                cardW = 285;
                cardH = 365;
                const col = i % 2;
                const row = Math.floor(i / 2);
                cx = W / 2 + (col === 0 ? -162 : 162);
                cy = 400 + row * 425;
            } else {
                cardW = 250;
                cardH = 335;
                const totalW = count * cardW + (count - 1) * 34;
                const startX = (W - totalW) / 2 + cardW / 2;
                cx = startX + i * (cardW + 34);
                cy = H / 2 + 34 + (i % 2 === 0 ? -14 : 18);
            }

            const bob = Math.sin(t * 2 + i * 1.4) * 5;
            ctx.save();
            ctx.translate(cx, cy + bob + (1 - itemP) * 40);
            ctx.rotate(tilts[i % tilts.length]);
            ctx.scale(0.82 + 0.18 * itemP, 0.82 + 0.18 * itemP);
            ctx.globalAlpha *= itemP;

            // Polaroid paper frame
            drawRoundedRectPath(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 8);
            ctx.fillStyle = '#fffdf9';
            ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
            ctx.shadowBlur = 24;
            ctx.shadowOffsetY = 10;
            ctx.fill();

            ctx.shadowColor = 'transparent';
            const pad = 14;
            const photoW = cardW - pad * 2;
            const photoH = cardH - pad - 68;
            if (item.img) {
                drawImageCover(ctx, item.img, -cardW / 2 + pad, -cardH / 2 + pad, photoW, photoH, 4, 1.03);
            }

            // Caption
            ctx.fillStyle = '#3c2b33';
            ctx.font = `600 ${isPortrait ? 38 : 34}px Caveat, cursive`;
            ctx.textAlign = 'center';
            ctx.fillText(item.caption || '', 0, cardH / 2 - 20);

            ctx.restore();
        }
    }

    // SCENE 6: Closing Wish ("You Are My Universe")
    function drawSceneClosing(ctx, W, H, p, t, data) {
        const isPortrait = H > W;
        const enter = easeOutCubic(clamp01(p * 3.5));

        const gx = isPortrait ? 44 : 110;
        const gy = isPortrait ? 115 : 62;
        const gw = W - gx * 2;
        const gh = H - gy * 2;

        ctx.save();
        ctx.translate(0, (1 - enter) * 28);
        drawGlassPanel(ctx, gx, gy, gw, gh, 28);

        // Title
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffb6c1';
        ctx.shadowColor = 'rgba(255, 182, 193, 0.55)';
        ctx.shadowBlur = 16;
        ctx.font = `600 ${isPortrait ? 64 : 58}px Caveat, cursive`;
        ctx.fillText(data.closingTitle, W / 2, gy + (isPortrait ? 92 : 76));

        // Clipped scrollable closing paragraphs
        ctx.shadowColor = 'transparent';
        const clipX = gx + 36;
        const clipY = gy + (isPortrait ? 124 : 104);
        const clipW = gw - 72;
        const footerH = isPortrait ? 175 : 140;
        const clipH = gh - (clipY - gy) - footerH;

        const fontSize = isPortrait ? 22 : 21;
        const lineHeight = isPortrait ? 35 : 32;
        ctx.font = `400 ${fontSize}px Outfit, sans-serif`;

        const allLines = [];
        data.closingParagraphs.forEach((para, idx) => {
            const lines = wrapTextLines(ctx, para, clipW - 12);
            lines.forEach(l => allLines.push(l));
            if (idx < data.closingParagraphs.length - 1) allLines.push('');
        });

        const totalH = allLines.length * lineHeight;
        const maxScroll = Math.max(0, totalH - clipH + 20);
        const scrollProgress = easeInOutSine(clamp01((p - 0.12) / 0.76));
        const scrollY = maxScroll * scrollProgress;

        ctx.save();
        ctx.beginPath();
        ctx.rect(clipX, clipY, clipW, clipH);
        ctx.clip();

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        let yCursor = clipY + 30 - scrollY;
        allLines.forEach(line => {
            if (line !== '') {
                ctx.fillText(line, W / 2, yCursor);
            }
            yCursor += lineHeight;
        });
        ctx.restore();

        // Divider + Sender Name
        const divY = gy + gh - footerH + 22;
        ctx.strokeStyle = 'rgba(255, 182, 193, 0.35)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(gx + 55, divY);
        ctx.lineTo(gx + gw - 55, divY);
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
        ctx.font = '400 19px Outfit, sans-serif';
        ctx.fillText(data.senderPrefix, W / 2, divY + 42);

        if (data.senderName) {
            ctx.fillStyle = '#ffb6c1';
            ctx.shadowColor = 'rgba(255, 182, 193, 0.6)';
            ctx.shadowBlur = 14;
            ctx.font = '600 54px Caveat, cursive';
            ctx.fillText(data.senderName, W / 2, divY + 104);
        }

        ctx.restore();
    }

    // SCENE 7: Milk Chocolate Birthday Cake + 27 Candles Blow-Out + Confetti
    function drawCakeCandleDigit(ctx, digit, x, y, flameState, t, phaseOffset) {
        ctx.save();
        ctx.translate(x, y);

        // Gold stick base
        ctx.fillStyle = '#e3b868';
        drawRoundedRectPath(ctx, -3, 2, 6, 10, 2);
        ctx.fill();

        // Wick
        ctx.strokeStyle = '#3c261c';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -64);
        ctx.lineTo(0, -54);
        ctx.stroke();

        // Cream-gold wax digit body
        const waxGrad = ctx.createLinearGradient(-16, -56, 16, 4);
        waxGrad.addColorStop(0, '#fffaf0');
        waxGrad.addColorStop(0.38, '#f7e3be');
        waxGrad.addColorStop(0.75, '#e3b878');
        waxGrad.addColorStop(1, '#c4904d');

        ctx.font = '700 66px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.shadowColor = 'rgba(242, 200, 130, 0.45)';
        ctx.shadowBlur = 12;
        ctx.fillStyle = waxGrad;
        ctx.fillText(digit, 0, 2);

        ctx.shadowColor = 'transparent';
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = '#f0c97e';
        ctx.strokeText(digit, 0, 2);

        // Flame or Smoke
        const fx = 0;
        const fy = -66;
        if (flameState.alpha > 0.02) {
            const flickX = Math.sin(t * 16 + phaseOffset) * 1.8 + flameState.lean * 6;
            const flickScale = (0.94 + 0.1 * Math.sin(t * 21 + phaseOffset)) * flameState.scale;

            ctx.save();
            ctx.translate(fx, fy);
            ctx.scale(flickScale, flickScale);
            ctx.globalAlpha *= flameState.alpha;

            // Warm outer glow
            const glow = ctx.createRadialGradient(flickX, -14, 2, flickX, -14, 34);
            glow.addColorStop(0, 'rgba(255, 200, 95, 0.72)');
            glow.addColorStop(0.5, 'rgba(255, 135, 60, 0.28)');
            glow.addColorStop(1, 'rgba(255, 100, 0, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(flickX, -14, 34, 0, Math.PI * 2);
            ctx.fill();

            // Teardrop outer flame
            const flameGrad = ctx.createLinearGradient(0, 2, 0, -32);
            flameGrad.addColorStop(0, '#fff8cc');
            flameGrad.addColorStop(0.4, '#ffd04d');
            flameGrad.addColorStop(0.8, '#ff8520');
            flameGrad.addColorStop(1, 'rgba(255, 70, 0, 0.2)');
            ctx.fillStyle = flameGrad;
            ctx.beginPath();
            ctx.moveTo(0, 2);
            ctx.bezierCurveTo(-11, -6, -9, -22, flickX, -32);
            ctx.bezierCurveTo(9, -22, 11, -6, 0, 2);
            ctx.closePath();
            ctx.fill();

            // Inner white-gold core
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.moveTo(0, -1);
            ctx.bezierCurveTo(-4, -5, -4, -13, flickX * 0.4, -17);
            ctx.bezierCurveTo(4, -13, 4, -5, 0, -1);
            ctx.closePath();
            ctx.fill();

            ctx.restore();
        } else if (flameState.smoke > 0 && flameState.smoke < 1) {
            // Rising smoke curl
            const sp = flameState.smoke;
            ctx.save();
            ctx.globalAlpha *= (1 - sp) * 0.55;
            ctx.strokeStyle = 'rgba(230, 220, 235, 0.75)';
            ctx.lineWidth = 3.5 * (1 - sp * 0.4);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(fx, fy - sp * 10);
            ctx.quadraticCurveTo(fx + Math.sin(sp * 8 + phaseOffset) * 10, fy - 24 - sp * 28, fx + Math.cos(sp * 6) * 8, fy - 48 - sp * 45);
            ctx.stroke();
            ctx.restore();
        }

        ctx.restore();
    }

    function drawMilkChocolateCake(ctx, cx, cy, scale, t, candleDigits, blowP) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(scale, scale);

        // Warm caramel glow underneath
        const glow = ctx.createRadialGradient(0, 128, 12, 0, 128, 185);
        glow.addColorStop(0, 'rgba(235, 190, 130, 0.40)');
        glow.addColorStop(0.55, 'rgba(180, 120, 70, 0.16)');
        glow.addColorStop(1, 'rgba(180, 120, 70, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.ellipse(0, 128, 185, 58, 0, 0, Math.PI * 2);
        ctx.fill();

        // Pedestal Cake Stand
        // Base
        const baseGrad = ctx.createLinearGradient(0, 125, 0, 140);
        baseGrad.addColorStop(0, '#faf2e6');
        baseGrad.addColorStop(0.65, '#e5d1b7');
        baseGrad.addColorStop(1, '#bfa483');
        ctx.fillStyle = baseGrad;
        drawRoundedRectPath(ctx, -64, 126, 128, 13, 6);
        ctx.fill();

        // Stem
        const stemGrad = ctx.createLinearGradient(-20, 105, 20, 105);
        stemGrad.addColorStop(0, '#d6bfa1');
        stemGrad.addColorStop(0.45, '#fffdf9');
        stemGrad.addColorStop(1, '#cfb696');
        ctx.fillStyle = stemGrad;
        ctx.beginPath();
        ctx.moveTo(-15, 104);
        ctx.lineTo(15, 104);
        ctx.lineTo(22, 128);
        ctx.lineTo(-22, 128);
        ctx.closePath();
        ctx.fill();

        // Plate
        const plateGrad = ctx.createLinearGradient(0, 92, 0, 108);
        plateGrad.addColorStop(0, '#fffdf9');
        plateGrad.addColorStop(0.55, '#f5eadb');
        plateGrad.addColorStop(1, '#d6bfa1');
        ctx.fillStyle = plateGrad;
        drawRoundedRectPath(ctx, -142, 92, 284, 15, 8);
        ctx.fill();
        ctx.strokeStyle = '#f0c97e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-136, 93);
        ctx.lineTo(136, 93);
        ctx.stroke();

        // ---- TIER 2 (Bottom - Soft Milk Chocolate Cream) ----
        const t2W = 248, t2H = 88, t2Y = 6;
        const t2Grad = ctx.createLinearGradient(-t2W / 2, 0, t2W / 2, 0);
        t2Grad.addColorStop(0, '#d8b38f');
        t2Grad.addColorStop(0.24, '#c89c74');
        t2Grad.addColorStop(0.62, '#b6875d');
        t2Grad.addColorStop(0.9, '#9c6d45');
        t2Grad.addColorStop(1, '#845833');
        drawRoundedRectPath(ctx, -t2W / 2, t2Y, t2W, t2H, 14);
        ctx.fillStyle = t2Grad;
        ctx.shadowColor = 'rgba(18, 8, 4, 0.48)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 8;
        ctx.fill();
        ctx.shadowColor = 'transparent';

        // Glossy Dark Chocolate Ganache Drips on Tier 2
        const dripHeights = [22, 31, 18, 28, 25, 20, 32, 19, 27, 21];
        const dripCount = dripHeights.length;
        for (let i = 0; i < dripCount; i++) {
            const dx = -t2W / 2 + 16 + (i * (t2W - 32)) / (dripCount - 1);
            const dh = dripHeights[i] * (1 + 0.04 * Math.sin(t * 2 + i));
            const dg = ctx.createLinearGradient(0, t2Y, 0, t2Y + dh);
            dg.addColorStop(0, '#6e3f20');
            dg.addColorStop(0.65, '#522c14');
            dg.addColorStop(1, '#3a1d0b');
            ctx.fillStyle = dg;
            drawRoundedRectPath(ctx, dx - 7, t2Y + 2, 14, dh, 7);
            ctx.fill();
        }

        // Lambeth Swags on Tier 2
        ctx.strokeStyle = '#f7e6ce';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const segW2 = t2W / 4;
        ctx.moveTo(-t2W / 2 + 6, t2Y + 42);
        for (let i = 0; i < 4; i++) {
            const sx = -t2W / 2 + 6 + i * ((t2W - 12) / 4);
            const ex = -t2W / 2 + 6 + (i + 1) * ((t2W - 12) / 4);
            ctx.quadraticCurveTo((sx + ex) / 2, t2Y + 66, ex, t2Y + 42);
        }
        ctx.stroke();

        // Chocolate heart in center of Tier 2
        ctx.fillStyle = '#6d3e1e';
        ctx.strokeStyle = '#f7e6ce';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, t2Y + 66);
        ctx.bezierCurveTo(-10, t2Y + 58, -11, t2Y + 48, -4, t2Y + 48);
        ctx.bezierCurveTo(-1, t2Y + 48, 0, t2Y + 51, 0, t2Y + 51);
        ctx.bezierCurveTo(0, t2Y + 51, 1, t2Y + 48, 4, t2Y + 48);
        ctx.bezierCurveTo(11, t2Y + 48, 10, t2Y + 58, 0, t2Y + 66);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Bottom vanilla cream scallop piping
        for (let i = 0; i < 13; i++) {
            const px = -t2W / 2 + 6 + (i * (t2W - 12)) / 12;
            const pg = ctx.createRadialGradient(px - 2, t2Y + t2H - 4, 1, px, t2Y + t2H - 1, 10);
            pg.addColorStop(0, '#fffdf8');
            pg.addColorStop(0.6, '#f7e9d4');
            pg.addColorStop(1, '#d8b791');
            ctx.fillStyle = pg;
            ctx.beginPath();
            ctx.ellipse(px, t2Y + t2H - 1, 10, 7, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        // ---- TIER 1 (Top - Creamy Milk Chocolate Buttercream) ----
        const t1W = 174, t1H = 68, t1Y = -60;
        const t1Grad = ctx.createLinearGradient(-t1W / 2, 0, t1W / 2, 0);
        t1Grad.addColorStop(0, '#b9875d');
        t1Grad.addColorStop(0.22, '#9e6c44');
        t1Grad.addColorStop(0.58, '#8a5933');
        t1Grad.addColorStop(0.88, '#754825');
        t1Grad.addColorStop(1, '#5f3719');
        drawRoundedRectPath(ctx, -t1W / 2, t1Y, t1W, t1H, 14);
        ctx.fillStyle = t1Grad;
        ctx.shadowColor = 'rgba(25, 10, 4, 0.45)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 6;
        ctx.fill();
        ctx.shadowColor = 'transparent';

        // Mid piping between Tier 1 & Tier 2
        for (let i = 0; i < 11; i++) {
            const px = -t1W / 2 + 4 + (i * (t1W - 8)) / 10;
            const pg = ctx.createRadialGradient(px - 2, t2Y - 2, 1, px, t2Y + 1, 9);
            pg.addColorStop(0, '#fffdf8');
            pg.addColorStop(0.6, '#f7e9d4');
            pg.addColorStop(1, '#d8b791');
            ctx.fillStyle = pg;
            ctx.beginPath();
            ctx.ellipse(px, t2Y + 1, 8.5, 6, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        // Lambeth Swags on Tier 1
        ctx.strokeStyle = '#fff6e8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-t1W / 2 + 6, t1Y + 20);
        for (let i = 0; i < 4; i++) {
            const sx = -t1W / 2 + 6 + i * ((t1W - 12) / 4);
            const ex = -t1W / 2 + 6 + (i + 1) * ((t1W - 12) / 4);
            ctx.quadraticCurveTo((sx + ex) / 2, t1Y + 40, ex, t1Y + 20);
        }
        ctx.stroke();

        // Caramel Satin Bow in center of Tier 1
        ctx.save();
        ctx.translate(0, t1Y + 38);
        ctx.strokeStyle = '#6f3f1d';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-2, 2); ctx.quadraticCurveTo(-7, 10, -13, 18);
        ctx.moveTo(2, 2); ctx.quadraticCurveTo(7, 10, 13, 18);
        ctx.stroke();

        ctx.fillStyle = '#d8a26d';
        ctx.strokeStyle = '#f7e3c6';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(-10, 0, 10, 6, -0.15, 0, Math.PI * 2);
        ctx.ellipse(10, 0, 10, 6, 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#e8be8e';
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Top vanilla cream scallop piping on Tier 1
        for (let i = 0; i < 9; i++) {
            const px = -t1W / 2 + 6 + (i * (t1W - 12)) / 8;
            const pg = ctx.createRadialGradient(px - 2, t1Y - 3, 1, px, t1Y, 10);
            pg.addColorStop(0, '#fffdf8');
            pg.addColorStop(0.6, '#f7e9d4');
            pg.addColorStop(1, '#d8b791');
            ctx.fillStyle = pg;
            ctx.beginPath();
            ctx.ellipse(px, t1Y, 10, 6.5, 0, 0, Math.PI * 2);
            ctx.fill();
        }

        // ---- NUMBER CANDLES (e.g. "27") ----
        const digits = (candleDigits || '27').split('');
        const spacing = 46;
        const startX = -((digits.length - 1) * spacing) / 2;

        digits.forEach((digit, idx) => {
            // Stagger flame blow-out slightly per digit
            const localBlow = clamp01((blowP - idx * 0.12) / 0.6);
            let flameState;
            if (localBlow <= 0) {
                flameState = { alpha: 1, scale: 1, lean: 0, smoke: 0 };
            } else if (localBlow < 1) {
                flameState = {
                    alpha: 1 - localBlow,
                    scale: 1 - localBlow * 0.6,
                    lean: localBlow,
                    smoke: 0
                };
            } else {
                const smokeP = clamp01((blowP - (0.6 + idx * 0.12)) / 0.45);
                flameState = { alpha: 0, scale: 0, lean: 1, smoke: smokeP };
            }

            drawCakeCandleDigit(ctx, digit, startX + idx * spacing, t1Y - 8, flameState, t, idx * 2.1);
        });

        ctx.restore();
    }

    function drawSceneCakeFinale(ctx, W, H, p, t, data, confetti) {
        const isPortrait = H > W;
        const enter = easeOutCubic(clamp01(p * 3.5));

        // Blow timeline inside Scene 7:
        // 0.00 -> 0.36: Burning brightly ("Make a wish... ✨")
        // 0.36 -> 0.54: Blowing out
        // 0.54 -> 1.00: Extinguished + Confetti + Birthday wish!
        const blowP = clamp01((p - 0.36) / 0.24);
        const confettiElapsed = Math.max(0, (p - 0.52) * 5.5);

        ctx.save();
        ctx.globalAlpha *= enter;

        // Top Message
        ctx.textAlign = 'center';
        const msgY = isPortrait ? 225 : 112;
        if (p < 0.36) {
            ctx.fillStyle = '#ffeef4';
            ctx.shadowColor = 'rgba(255, 182, 193, 0.5)';
            ctx.shadowBlur = 14;
            ctx.font = `600 ${isPortrait ? 52 : 46}px Caveat, cursive`;
            ctx.fillText('Make a wish... ✨', W / 2, msgY);
        } else if (p < 0.54) {
            ctx.fillStyle = '#fff3d6';
            ctx.shadowColor = 'rgba(255, 210, 120, 0.5)';
            ctx.shadowBlur = 14;
            ctx.font = `600 ${isPortrait ? 50 : 44}px Caveat, cursive`;
            ctx.fillText('Meniup lilin... 🌬️', W / 2, msgY);
        } else {
            const wishEnter = easeOutCubic(clamp01((p - 0.54) * 4));
            ctx.save();
            ctx.globalAlpha *= wishEnter;
            ctx.fillStyle = '#ffb6c1';
            ctx.shadowColor = 'rgba(255, 182, 193, 0.75)';
            ctx.shadowBlur = 22;
            ctx.font = `600 ${isPortrait ? 56 : 50}px Caveat, cursive`;
            ctx.fillText('Happy Birthday! 🎂🤍', W / 2, msgY - 12);

            ctx.fillStyle = '#fff5fa';
            ctx.shadowBlur = 10;
            ctx.font = `400 ${isPortrait ? 24 : 22}px Outfit, sans-serif`;
            ctx.fillText('Semoga semua harapanmu terwujud ✨', W / 2, msgY + 34);
            ctx.restore();
        }

        // Cake
        const cakeScale = isPortrait ? 1.48 : 1.18;
        const cakeY = isPortrait ? (H / 2 + 65) : (H / 2 + 52);
        drawMilkChocolateCake(ctx, W / 2, cakeY, cakeScale, t, data.candleDigits, blowP);

        // Confetti burst after blow out
        if (confettiElapsed > 0) {
            const originX = W / 2;
            const originY = cakeY - 90 * cakeScale;
            const gravity = 440;
            confetti.forEach(c => {
                const x = originX + c.vx * confettiElapsed;
                const y = originY + c.vy * confettiElapsed + 0.5 * gravity * confettiElapsed * confettiElapsed;
                const rot = c.rot + c.vrot * confettiElapsed;
                const alpha = clamp01(1 - Math.max(0, confettiElapsed - 1.8) / 1.4);
                if (alpha <= 0 || y > H + 40) return;

                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(rot);
                ctx.globalAlpha *= alpha;
                ctx.fillStyle = c.color;
                ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
                ctx.restore();
            });
        }

        // Footer sign-off
        if (data.senderName) {
            ctx.shadowColor = 'transparent';
            ctx.fillStyle = 'rgba(255, 224, 236, 0.85)';
            ctx.font = `600 ${isPortrait ? 34 : 30}px Caveat, cursive`;
            ctx.fillText(`— With all my love, ${data.senderName} 🤍 —`, W / 2, isPortrait ? H - 125 : H - 46);
        }

        ctx.restore();
    }

    // ---------------------------------------------------------
    // 4. AUDIO SETUP & RECORDING ENGINE
    // ---------------------------------------------------------
    function pickSupportedMimeType() {
        if (typeof MediaRecorder === 'undefined') return '';
        const candidates = [
            'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
            'video/mp4;codecs=avc1,mp4a',
            'video/mp4',
            'video/webm;codecs=vp9,opus',
            'video/webm;codecs=vp8,opus',
            'video/webm;codecs=vp9',
            'video/webm;codecs=vp8',
            'video/webm'
        ];
        for (const mime of candidates) {
            try {
                if (MediaRecorder.isTypeSupported(mime)) return mime;
            } catch (_) { /* ignore */ }
        }
        return '';
    }

    async function setupExportAudio(songSrc, totalSeconds, hearPreview) {
        if (!songSrc) return null;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;

        const audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') {
            await audioCtx.resume().catch(() => { });
        }
        const dest = audioCtx.createMediaStreamDestination();
        const gainNode = audioCtx.createGain();
        gainNode.connect(dest);
        if (hearPreview) {
            gainNode.connect(audioCtx.destination);
        }

        const encodedSrc = encodeURI(songSrc);

        // Preferred: fetch + decodeAudioData (cleanest, repeatable, sample-accurate)
        try {
            const resp = await fetch(encodedSrc);
            if (!resp.ok) throw new Error('HTTP ' + resp.status);
            const buf = await resp.arrayBuffer();
            const audioBuffer = await audioCtx.decodeAudioData(buf);

            const source = audioCtx.createBufferSource();
            source.buffer = audioBuffer;
            source.loop = true;
            source.connect(gainNode);

            const now = audioCtx.currentTime;
            gainNode.gain.setValueAtTime(0.001, now);
            gainNode.gain.linearRampToValueAtTime(0.85, now + 1.0);
            gainNode.gain.setValueAtTime(0.85, Math.max(now + 1.1, now + totalSeconds - 2.2));
            gainNode.gain.linearRampToValueAtTime(0.001, now + totalSeconds);

            state.audioCtx = audioCtx;
            state.audioSource = source;

            return {
                track: dest.stream.getAudioTracks()[0] || null,
                start: () => source.start(0)
            };
        } catch (err) {
            // Fallback: HTMLAudioElement -> MediaElementAudioSourceNode
            try {
                const el = new Audio(encodedSrc);
                el.crossOrigin = 'anonymous';
                el.loop = true;
                const mediaSrc = audioCtx.createMediaElementSource(el);
                mediaSrc.connect(gainNode);

                const now = audioCtx.currentTime;
                gainNode.gain.setValueAtTime(0.85, now);
                gainNode.gain.setValueAtTime(0.85, Math.max(now + 1, now + totalSeconds - 2.0));
                gainNode.gain.linearRampToValueAtTime(0.001, now + totalSeconds);

                state.audioCtx = audioCtx;
                state.audioElFallback = el;

                return {
                    track: dest.stream.getAudioTracks()[0] || null,
                    start: () => el.play().catch(() => { })
                };
            } catch (_) {
                audioCtx.close().catch(() => { });
                return null;
            }
        }
    }

    function cleanupExportResources() {
        if (state.rafId) {
            cancelAnimationFrame(state.rafId);
            state.rafId = null;
        }
        if (state.liveScrollTimer) {
            clearInterval(state.liveScrollTimer);
            state.liveScrollTimer = null;
        }
        if (state.audioSource) {
            try { state.audioSource.stop(); } catch (_) { }
            state.audioSource = null;
        }
        if (state.audioElFallback) {
            try { state.audioElFallback.pause(); } catch (_) { }
            state.audioElFallback = null;
        }
        if (state.audioCtx) {
            state.audioCtx.close().catch(() => { });
            state.audioCtx = null;
        }
        if (state.offscreenVideo) {
            try { state.offscreenVideo.pause(); } catch (_) { }
            state.offscreenVideo = null;
        }
        if (state.liveStream) {
            state.liveStream.getTracks().forEach(t => t.stop());
            state.liveStream = null;
        }
        state.recorder = null;
        state.isRendering = false;
    }

    function formatFileSize(bytes) {
        if (!bytes) return '0 MB';
        const mb = bytes / (1024 * 1024);
        return mb >= 1 ? mb.toFixed(1) + ' MB' : Math.round(bytes / 1024) + ' KB';
    }

    // ---------------------------------------------------------
    // 5. MODAL UI CONTROLLERS
    // ---------------------------------------------------------
    function setModalView(viewName) {
        const views = ['export-view-config', 'export-view-progress', 'export-view-result', 'export-view-error'];
        views.forEach(id => {
            const el = document.getElementById(id);
            if (el) el.style.display = (id === viewName) ? 'block' : 'none';
        });
    }

    function showExportError(message) {
        const msgEl = document.getElementById('export-error-msg');
        if (msgEl) msgEl.textContent = message;
        setModalView('export-view-error');
    }

    function populateMusicOptions() {
        const select = document.getElementById('export-music-select');
        if (!select) return;
        const songs = getPlaylistEntries();
        const activeIdx = (typeof currentSongIndex === 'number' && songs[currentSongIndex]) ? currentSongIndex : 0;

        select.innerHTML = '';
        songs.forEach((song, idx) => {
            const opt = document.createElement('option');
            opt.value = song.src;
            opt.textContent = `🎵 ${song.title} — ${song.artist}`;
            if (idx === activeIdx) opt.selected = true;
            select.appendChild(opt);
        });

        const muteOpt = document.createElement('option');
        muteOpt.value = '';
        muteOpt.textContent = '🔇 Tanpa Musik';
        select.appendChild(muteOpt);
    }

    function updateDesktopLiveOptionVisibility() {
        const liveBtn = document.getElementById('btn-live-record-desktop');
        if (!liveBtn) return;
        const canDisplayMedia = !!(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function');
        const isSmallMobile = window.matchMedia('(max-width: 768px) and (pointer: coarse)').matches;
        liveBtn.style.display = (canDisplayMedia && !isSmallMobile) ? 'inline-flex' : 'none';
    }

    window.bukaModalExportVideo = function () {
        const modal = document.getElementById('video-export-modal');
        if (!modal) return;

        populateMusicOptions();
        updateDesktopLiveOptionVisibility();

        // Check file:// warning
        const fileWarn = document.getElementById('export-file-warning');
        if (fileWarn) {
            fileWarn.style.display = (window.location.protocol === 'file:') ? 'block' : 'none';
        }

        if (!state.isRendering) {
            setModalView(state.resultUrl ? 'export-view-result' : 'export-view-config');
        }

        modal.classList.add('active');
        requestAnimationFrame(() => modal.classList.add('visible'));
        document.body.style.overflow = 'hidden';
    };

    window.tutupModalExportVideo = function () {
        const modal = document.getElementById('video-export-modal');
        if (!modal) return;

        if (state.isRendering) {
            window.batalExportVideo();
        }

        modal.classList.remove('visible');
        setTimeout(() => {
            modal.classList.remove('active');
            document.body.style.overflow = '';
            // Resume background music if it was playing prior to export
            if (state.wasBgMusicPlaying) {
                state.wasBgMusicPlaying = false;
                const bgMusic = document.getElementById('bg-music');
                if (bgMusic && bgMusic.paused) {
                    bgMusic.play().catch(() => { });
                }
            }
        }, 320);
    };

    window.kembaliKePengaturanExport = function () {
        const previewVid = document.getElementById('export-result-video');
        if (previewVid) previewVid.pause();
        setModalView('export-view-config');
    };

    window.batalExportVideo = function () {
        state.cancelRequested = true;
        if (state.recorder && state.recorder.state !== 'inactive') {
            try { state.recorder.stop(); } catch (_) { }
        }
        cleanupExportResources();
        setModalView('export-view-config');
    };

    // ---------------------------------------------------------
    // 6. MAIN RENDER PIPELINE (CANVAS + WEB AUDIO -> VIDEO)
    // ---------------------------------------------------------
    window.mulaiConvertWebsiteKeVideo = async function () {
        if (state.isRendering) return;

        if (typeof MediaRecorder === 'undefined') {
            showExportError('Browser ini belum mendukung perekaman video otomatis. Coba buka menggunakan Chrome, Edge, atau Safari versi terbaru ya.');
            return;
        }

        const ratioVal = document.getElementById('export-ratio-select')?.value || '9:16';
        const durationMode = document.getElementById('export-duration-select')?.value || 'standard';
        const songSrc = document.getElementById('export-music-select')?.value || '';

        const W = ratioVal === '16:9' ? 1280 : 720;
        const H = ratioVal === '16:9' ? 720 : 1280;
        const scaleDur = durationMode === 'full' ? 1.45 : 1.0;

        // Define 7 scenes timeline (seconds)
        const sceneDefs = [
            { id: 'intro', label: 'Scene 1/7 • Pembuka & Foto Ultah', dur: 4.5 * scaleDur },
            { id: 'letter', label: 'Scene 2/7 • A Letter For You', dur: 8.5 * scaleDur },
            { id: 'memories', label: 'Scene 3/7 • Video Call Memories', dur: 6.0 * scaleDur },
            { id: 'video', label: 'Scene 4/7 • Video Kenangan', dur: 5.5 * scaleDur },
            { id: 'polaroids', label: 'Scene 5/7 • Galeri Polaroid', dur: 4.2 * scaleDur },
            { id: 'closing', label: 'Scene 6/7 • Pesan Penutup', dur: 5.3 * scaleDur },
            { id: 'cake', label: 'Scene 7/7 • Kue Coklat Susu & Tiup Lilin', dur: 5.5 * scaleDur }
        ];

        let acc = 0;
        const scenes = sceneDefs.map(s => {
            const start = acc;
            acc += s.dur;
            return { ...s, start, end: acc };
        });
        const totalDuration = acc;

        state.isRendering = true;
        state.cancelRequested = false;

        // Pause page's bg music so it doesn't clash
        const bgMusic = document.getElementById('bg-music');
        if (bgMusic && !bgMusic.paused) {
            state.wasBgMusicPlaying = true;
            bgMusic.pause();
        }

        setModalView('export-view-progress');
        const canvas = document.getElementById('export-preview-canvas');
        const progressFill = document.getElementById('export-progress-fill');
        const progressPercent = document.getElementById('export-progress-percent');
        const statusText = document.getElementById('export-status-text');

        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');

        if (progressFill) progressFill.style.width = '2%';
        if (progressPercent) progressPercent.textContent = '0%';
        if (statusText) statusText.textContent = 'Menyiapkan foto, font & musik...';

        try {
            // Wait for fonts
            if (document.fonts && document.fonts.ready) {
                await document.fonts.ready;
            }

            // Read live content from DOM
            const data = collectWebsiteContent();

            // Preload all images & memory video in parallel
            const [introPhoto, galleryImages, polaroidImgs, memoryVideo] = await Promise.all([
                loadImage(data.introPhotoSrc),
                Promise.all(data.galleryImages.map(src => loadImage(src))),
                Promise.all(data.polaroids.map(p => loadImage(p.src))),
                loadOffscreenVideo(data.memoryVideoSrc)
            ]);

            if (state.cancelRequested) return;

            // Warm up offscreen video playback for mobile Safari compatibility
            if (memoryVideo) {
                try {
                    await memoryVideo.play();
                    memoryVideo.pause();
                    memoryVideo.currentTime = 0;
                } catch (_) { /* ignore */ }
            }

            state.offscreenVideo = memoryVideo;
            const assets = {
                introPhoto,
                galleryImages,
                polaroids: data.polaroids.map((p, idx) => ({
                    caption: p.caption,
                    img: polaroidImgs[idx]
                })),
                memoryVideo
            };

            // Prepare audio track
            const audioSetup = await setupExportAudio(songSrc, totalDuration, true);
            if (state.cancelRequested) return;

            // Prepare MediaStream from Canvas + Audio
            let canvasStream;
            try {
                canvasStream = canvas.captureStream(30);
            } catch (secErr) {
                throw new Error('Browser memblokir ekspor canvas pada mode file lokal (file://). Jalankan website lewat Live Server atau hosting web (HTTPS) lalu coba lagi.');
            }

            const tracks = [...canvasStream.getVideoTracks()];
            if (audioSetup && audioSetup.track) {
                tracks.push(audioSetup.track);
            }
            const combinedStream = new MediaStream(tracks);

            const mimeType = pickSupportedMimeType();
            const isMp4 = mimeType.includes('mp4');
            state.resultExt = isMp4 ? 'mp4' : 'webm';

            let recorder;
            const recOptions = {
                videoBitsPerSecond: 4500000,
                audioBitsPerSecond: 128000
            };
            if (mimeType) recOptions.mimeType = mimeType;

            try {
                recorder = new MediaRecorder(combinedStream, recOptions);
            } catch (_) {
                recorder = mimeType ? new MediaRecorder(combinedStream, { mimeType }) : new MediaRecorder(combinedStream);
            }

            state.recorder = recorder;
            const chunks = [];
            recorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) chunks.push(e.data);
            };

            const recordingFinished = new Promise((resolve, reject) => {
                recorder.onstop = () => {
                    if (state.cancelRequested) return resolve(null);
                    const blobType = mimeType || (isMp4 ? 'video/mp4' : 'video/webm');
                    resolve(new Blob(chunks, { type: blobType }));
                };
                recorder.onerror = (e) => reject(e.error || new Error('Gagal merekam video.'));
            });

            // Static starfield, particles & confetti seeds
            const stars = createStarfield(115);
            const particles = createFloatingParticles(18);
            const confetti = createConfettiParticles(95);

            // Start recording + audio
            recorder.start(250);
            if (audioSetup) audioSetup.start();

            const startTime = performance.now();
            let videoSceneStarted = false;
            const fadeDur = 0.65;

            const renderFrame = (now) => {
                if (state.cancelRequested) return;

                const elapsed = (now - startTime) / 1000;
                const progressRatio = clamp01(elapsed / totalDuration);

                // Find active scene
                let activeScene = scenes[scenes.length - 1];
                for (let i = 0; i < scenes.length; i++) {
                    if (elapsed < scenes[i].end) {
                        activeScene = scenes[i];
                        break;
                    }
                }

                // Sync offscreen video playback during Scene 4
                if (assets.memoryVideo) {
                    if (activeScene.id === 'video' && !videoSceneStarted) {
                        videoSceneStarted = true;
                        try {
                            assets.memoryVideo.currentTime = 0;
                            assets.memoryVideo.play().catch(() => { });
                        } catch (_) { }
                    } else if (activeScene.id !== 'video' && videoSceneStarted) {
                        videoSceneStarted = false;
                        try { assets.memoryVideo.pause(); } catch (_) { }
                    }
                }

                // Draw background
                drawCosmicBackground(ctx, W, H, elapsed, stars, particles);

                // Compute scene local progress & smooth fade in/out
                const localT = elapsed - activeScene.start;
                const localP = clamp01(localT / activeScene.dur);
                let sceneAlpha = 1;
                if (localT < fadeDur) {
                    sceneAlpha = easeOutCubic(localT / fadeDur);
                } else if (activeScene.end - elapsed < fadeDur) {
                    sceneAlpha = easeOutCubic((activeScene.end - elapsed) / fadeDur);
                }

                ctx.save();
                ctx.globalAlpha = clamp01(sceneAlpha);
                switch (activeScene.id) {
                    case 'intro':
                        drawSceneIntro(ctx, W, H, localP, elapsed, data, assets);
                        break;
                    case 'letter':
                        drawSceneLetter(ctx, W, H, localP, elapsed, data);
                        break;
                    case 'memories':
                        drawSceneMemories(ctx, W, H, localP, elapsed, data, assets);
                        break;
                    case 'video':
                        drawSceneVideo(ctx, W, H, localP, elapsed, data, assets);
                        break;
                    case 'polaroids':
                        drawScenePolaroids(ctx, W, H, localP, elapsed, data, assets);
                        break;
                    case 'closing':
                        drawSceneClosing(ctx, W, H, localP, elapsed, data);
                        break;
                    case 'cake':
                        drawSceneCakeFinale(ctx, W, H, localP, elapsed, data, confetti);
                        break;
                }
                ctx.restore();

                // Update Progress UI
                const pct = Math.min(99, Math.round(progressRatio * 100));
                if (progressFill) progressFill.style.width = pct + '%';
                if (progressPercent) progressPercent.textContent = pct + '%';
                if (statusText) statusText.textContent = activeScene.label;

                if (elapsed < totalDuration) {
                    state.rafId = requestAnimationFrame(renderFrame);
                } else {
                    if (progressFill) progressFill.style.width = '100%';
                    if (progressPercent) progressPercent.textContent = '100%';
                    if (statusText) statusText.textContent = 'Menyelesaikan file video...';
                    if (recorder.state !== 'inactive') {
                        recorder.stop();
                    }
                }
            };

            state.rafId = requestAnimationFrame(renderFrame);

            const blob = await recordingFinished;
            cleanupExportResources();

            if (!blob || state.cancelRequested) return;

            presentExportResult(blob, state.resultExt);
        } catch (err) {
            cleanupExportResources();
            if (!state.cancelRequested) {
                showExportError(err && err.message ? err.message : 'Terjadi kendala saat membuat video. Silakan coba lagi.');
            }
        }
    };

    // ---------------------------------------------------------
    // 7. MODE 2: REKAM LAYAR ASLI + AUTO-SCROLL (DESKTOP)
    // ---------------------------------------------------------
    window.mulaiRekamLayarAsli = async function () {
        if (state.isRendering) return;
        if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
            showExportError('Rekam layar asli hanya didukung di browser PC/Desktop. Gunakan tombol "Mulai Buat Video" untuk render otomatis ya!');
            return;
        }

        try {
            const stream = await navigator.mediaDevices.getDisplayMedia({
                video: { frameRate: 30 },
                audio: true,
                preferCurrentTab: true
            });

            state.isRendering = true;
            state.cancelRequested = false;
            state.liveStream = stream;

            const mimeType = pickSupportedMimeType();
            const isMp4 = mimeType.includes('mp4');
            state.resultExt = isMp4 ? 'mp4' : 'webm';

            let recorder;
            try {
                recorder = mimeType
                    ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5000000 })
                    : new MediaRecorder(stream);
            } catch (_) {
                recorder = new MediaRecorder(stream);
            }
            state.recorder = recorder;

            const chunks = [];
            recorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) chunks.push(e.data);
            };

            const finishLiveRecording = () => {
                const pill = document.getElementById('live-rec-pill');
                if (pill) pill.classList.remove('active');
                if (state.liveScrollTimer) {
                    clearInterval(state.liveScrollTimer);
                    state.liveScrollTimer = null;
                }
                if (recorder && recorder.state !== 'inactive') {
                    try { recorder.stop(); } catch (_) { }
                }
            };

            recorder.onstop = () => {
                const pill = document.getElementById('live-rec-pill');
                if (pill) pill.classList.remove('active');
                const blobType = mimeType || (isMp4 ? 'video/mp4' : 'video/webm');
                const blob = new Blob(chunks, { type: blobType });
                cleanupExportResources();

                const modal = document.getElementById('video-export-modal');
                if (modal) {
                    modal.classList.add('active');
                    requestAnimationFrame(() => modal.classList.add('visible'));
                    document.body.style.overflow = 'hidden';
                }
                presentExportResult(blob, state.resultExt);
            };

            // Stop if user clicks browser's native "Stop sharing" button
            const videoTrack = stream.getVideoTracks()[0];
            if (videoTrack) {
                videoTrack.addEventListener('ended', finishLiveRecording);
            }

            // Hide modal & show floating Stop pill
            const modal = document.getElementById('video-export-modal');
            if (modal) {
                modal.classList.remove('visible');
                modal.classList.remove('active');
                document.body.style.overflow = '';
            }
            const pill = document.getElementById('live-rec-pill');
            if (pill) pill.classList.add('active');

            // Jump to top & start recording
            window.scrollTo({ top: 0, behavior: 'instant' });
            recorder.start(250);

            // Smooth gentle auto-scroll down the page
            setTimeout(() => {
                if (!state.isRendering) return;
                state.liveScrollTimer = setInterval(() => {
                    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
                    if (window.scrollY >= maxScroll - 4) {
                        clearInterval(state.liveScrollTimer);
                        state.liveScrollTimer = null;
                        setTimeout(finishLiveRecording, 1500);
                    } else {
                        window.scrollBy(0, 2.5);
                    }
                }, 16);
            }, 900);

            window.hentikanRekamLayarAsli = finishLiveRecording;
        } catch (err) {
            cleanupExportResources();
            if (err && err.name !== 'NotAllowedError') {
                showExportError('Gagal memulai rekam layar: ' + (err.message || err.name));
            }
        }
    };

    // ---------------------------------------------------------
    // 8. HASIL, DOWNLOAD & SHARE
    // ---------------------------------------------------------
    function presentExportResult(blob, ext) {
        if (state.resultUrl) {
            URL.revokeObjectURL(state.resultUrl);
        }
        state.resultBlob = blob;
        state.resultExt = ext;
        state.resultUrl = URL.createObjectURL(blob);

        const previewVid = document.getElementById('export-result-video');
        if (previewVid) {
            previewVid.src = state.resultUrl;
            previewVid.load();
        }

        const metaEl = document.getElementById('export-result-meta');
        if (metaEl) {
            metaEl.textContent = `Format ${ext.toUpperCase()} • ${formatFileSize(blob.size)}`;
        }

        const shareBtn = document.getElementById('btn-share-video');
        if (shareBtn) {
            const canShareFile = !!(navigator.share && navigator.canShare);
            shareBtn.style.display = canShareFile ? 'inline-flex' : 'none';
        }

        setModalView('export-view-result');
    }

    window.downloadHasilVideo = function () {
        if (!state.resultUrl) return;
        const a = document.createElement('a');
        a.href = state.resultUrl;
        a.download = `Happy-Birthday-Memory.${state.resultExt}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
    };

    window.bagikanHasilVideo = async function () {
        if (!state.resultBlob || !navigator.share) return;
        try {
            const file = new File(
                [state.resultBlob],
                `Happy-Birthday-Memory.${state.resultExt}`,
                { type: state.resultBlob.type || `video/${state.resultExt}` }
            );
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({
                    title: 'Happy Birthday Memory Video 🤍',
                    files: [file]
                });
            } else {
                window.downloadHasilVideo();
            }
        } catch (err) {
            if (err && err.name !== 'AbortError') {
                window.downloadHasilVideo();
            }
        }
    };

    // Tutup modal saat klik backdrop (jika tidak sedang merender)
    document.addEventListener('DOMContentLoaded', () => {
        const modal = document.getElementById('video-export-modal');
        if (modal) {
            modal.addEventListener('click', (e) => {
                if (e.target === modal && !state.isRendering) {
                    window.tutupModalExportVideo();
                }
            });
        }
    });
})();
