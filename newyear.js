(function () {
    'use strict';

    var TARGET_YEAR = 2027;
    var TARGET_DATE = new Date(TARGET_YEAR, 0, 1, 0, 0, 0, 0);
    var YEAR_START = new Date(TARGET_YEAR - 1, 0, 1, 0, 0, 0, 0);

    var $ = function (s, r) { return (r || document).querySelector(s); };
    var RMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    var FINEQ = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)') : { matches: false };

    function isReduced() {
        return !!RMQ.matches;
    }

    function isLite() {
        return document.documentElement.classList.contains('lite');
    }

    function pad(n) {
        return n < 10 ? '0' + n : String(n);
    }

    /* ---------- 1. Populate Hanging String Lights ---------- */
    (function buildGarland() {
        var host = $('#nyGarland');
        if (!host) return;
        var count = Math.min(28, Math.max(12, Math.floor(window.innerWidth / 64)));
        var palette = [
            ['#ffe9ad', 'rgba(255, 224, 130, 0.8)'],
            ['#ffc288', 'rgba(255, 166, 98, 0.78)'],
            ['#fff8e1', 'rgba(255, 245, 200, 0.75)'],
            ['#bae6fd', 'rgba(125, 211, 252, 0.65)']
        ];
        var html = '';
        for (var i = 0; i < count; i++) {
            var c = palette[i % palette.length];
            var drop = (Math.sin((i / (count - 1 || 1)) * Math.PI) * 10 + (i % 2 === 0 ? 1 : 4)).toFixed(1);
            var dur = (2.1 + Math.random() * 2.2).toFixed(2);
            var dl = (-Math.random() * 3).toFixed(2);
            html += '<i class="ny-bulb" style="--bc:' + c[0] + ';--bglow:' + c[1] + ';--drop:' + drop + 'px;--dur:' + dur + 's;--dl:' + dl + 's"></i>';
        }
        host.innerHTML = html;
    })();

    /* ---------- 2. Populate Hero Card Sparkles ---------- */
    (function buildSparkles() {
        var host = $('#nySparkles');
        if (!host) return;
        var html = '';
        for (var i = 0; i < 16; i++) {
            var x = (4 + Math.random() * 92).toFixed(1);
            var y = (6 + Math.random() * 88).toFixed(1);
            var sz = (2 + Math.random() * 3.4).toFixed(1);
            var t = (2.2 + Math.random() * 3.2).toFixed(2);
            var dl = (-Math.random() * 4).toFixed(2);
            html += '<i class="ny-star" style="--x:' + x + '%;--y:' + y + '%;--sz:' + sz + 'px;--t:' + t + 's;--dl:' + dl + 's"></i>';
        }
        host.innerHTML = html;
    })();

    /* ---------- 3. Gentle Optional Firework Sparkle Sound ---------- */
    var audioCtx = null;
    function sfxAllowed() {
        try {
            return localStorage.getItem('uvx-sfx') !== '0';
        } catch (_) {
            return true;
        }
    }
    function playSparkSound() {
        if (!sfxAllowed()) return;
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try {
            if (!audioCtx) audioCtx = new AC();
            if (audioCtx.state === 'suspended') audioCtx.resume().catch(function () {});
            if (audioCtx.state !== 'running') return;
            var t = audioCtx.currentTime;
            var notes = [784, 1046.5, 1318.5, 1568];
            notes.forEach(function (f, i) {
                var o = audioCtx.createOscillator();
                var g = audioCtx.createGain();
                o.type = 'triangle';
                o.frequency.setValueAtTime(f, t + i * 0.055);
                g.gain.setValueAtTime(0.0001, t + i * 0.055);
                g.gain.exponentialRampToValueAtTime(0.045, t + i * 0.055 + 0.015);
                g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.055 + 0.38);
                o.connect(g);
                g.connect(audioCtx.destination);
                o.start(t + i * 0.055);
                o.stop(t + i * 0.055 + 0.42);
            });
        } catch (_) {}
    }

    /* ---------- 4. 3D Pointer Parallax on Hero Card ---------- */
    (function heroTilt() {
        var card = $('#nyCard');
        if (!card) return;
        var raf = 0, mx = 0, my = 0;

        function apply() {
            raf = 0;
            if (isReduced() || isLite() || !FINEQ.matches) return;
            var r = card.getBoundingClientRect();
            if (!r.width || !r.height) return;
            var x = Math.max(0, Math.min(1, (mx - r.left) / r.width));
            var y = Math.max(0, Math.min(1, (my - r.top) / r.height));
            card.style.setProperty('--ny-ry', ((x - 0.5) * 4.5).toFixed(2) + 'deg');
            card.style.setProperty('--ny-rx', (-(y - 0.5) * 3.8).toFixed(2) + 'deg');
            card.style.setProperty('--ny-gx', (x * r.width).toFixed(0) + 'px');
            card.style.setProperty('--ny-gy', (y * r.height).toFixed(0) + 'px');
        }

        card.addEventListener('pointerenter', function (e) {
            if (e.pointerType !== 'mouse' || isReduced() || isLite() || !FINEQ.matches) return;
            card.classList.add('ny-tilting');
        });
        card.addEventListener('pointermove', function (e) {
            if (e.pointerType !== 'mouse' || isReduced() || isLite() || !FINEQ.matches) return;
            if (e.target && e.target.closest && e.target.closest('button, a')) return;
            mx = e.clientX;
            my = e.clientY;
            if (!raf) raf = requestAnimationFrame(apply);
        }, { passive: true });
        card.addEventListener('pointerleave', function () {
            card.classList.remove('ny-tilting');
            ['--ny-rx', '--ny-ry', '--ny-gx', '--ny-gy'].forEach(function (k) {
                card.style.removeProperty(k);
            });
        });
    })();

    /* ---------- 5. Fireworks & Golden Confetti Canvas ---------- */
    var FX = (function initCanvas() {
        var canvas = $('#ny-canvas');
        if (!canvas || !canvas.getContext) {
            return { burst: function () {}, salvo: function () {}, setParty: function () {} };
        }
        var ctx = canvas.getContext('2d');
        var W = 0, H = 0, DPR = 1;
        var rockets = [];
        var sparks = [];
        var confetti = [];
        var partyMode = false;
        var raf = 0;
        var nextAuto = 0;

        var COLORS = [
            '#ffe8a3',
            '#f5cf7b',
            '#ff9c5c',
            '#fff7df',
            '#7dd3fc',
            '#fda4af',
            '#fcd34d'
        ];

        function resize() {
            DPR = Math.min(window.devicePixelRatio || 1, 2);
            W = window.innerWidth;
            H = window.innerHeight;
            canvas.width = Math.floor(W * DPR);
            canvas.height = Math.floor(H * DPR);
            ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        }

        function seedConfetti() {
            confetti = [];
            var n = FINEQ.matches ? 26 : 12;
            for (var i = 0; i < n; i++) {
                confetti.push({
                    x: Math.random() * W,
                    y: Math.random() * H,
                    vx: (Math.random() - 0.5) * 0.45,
                    vy: 0.35 + Math.random() * 0.75,
                    r: 1.8 + Math.random() * 2.8,
                    rot: Math.random() * Math.PI * 2,
                    vr: (Math.random() - 0.5) * 0.05,
                    col: COLORS[i % COLORS.length],
                    a: 0.25 + Math.random() * 0.45
                });
            }
        }

        function launchRocket(tx, ty) {
            if (isReduced()) return;
            var startX = tx !== undefined ? tx + (Math.random() - 0.5) * 60 : W * (0.14 + Math.random() * 0.72);
            var targetY = ty !== undefined ? ty : H * (0.12 + Math.random() * 0.34);
            var col = COLORS[Math.floor(Math.random() * COLORS.length)];
            rockets.push({
                x: startX,
                y: H + 12,
                vx: (tx !== undefined ? (tx - startX) * 0.02 : (Math.random() - 0.5) * 1.6),
                vy: -(8.5 + Math.random() * 3.8),
                targetY: targetY,
                col: col,
                trail: []
            });
        }

        function explode(x, y, baseCol) {
            var count = FINEQ.matches ? 56 : 34;
            var accent = COLORS[Math.floor(Math.random() * COLORS.length)];
            for (var i = 0; i < count; i++) {
                var ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
                var speed = 1.6 + Math.random() * 4.4;
                var ring = i % 3 === 0 ? 0.65 : 1;
                sparks.push({
                    x: x,
                    y: y,
                    px: x,
                    py: y,
                    vx: Math.cos(ang) * speed * ring,
                    vy: Math.sin(ang) * speed * ring,
                    life: 1,
                    decay: 0.011 + Math.random() * 0.012,
                    col: i % 2 === 0 ? baseCol : accent,
                    size: 1.5 + Math.random() * 1.8
                });
            }
        }

        function burstAt(x, y) {
            if (isReduced()) return;
            var col = COLORS[Math.floor(Math.random() * COLORS.length)];
            explode(x, y, col);
        }

        function salvo(count) {
            if (isReduced()) return;
            var total = count || 5;
            for (var i = 0; i < total; i++) {
                (function (idx) {
                    setTimeout(function () {
                        var x = W * (0.16 + ((idx + 0.5) / total) * 0.68) + (Math.random() - 0.5) * 50;
                        var y = H * (0.14 + Math.random() * 0.28);
                        launchRocket(x, y);
                    }, idx * 210);
                })(i);
            }
        }

        function tick(now) {
            raf = requestAnimationFrame(tick);
            if (document.hidden || isReduced()) {
                ctx.clearRect(0, 0, W, H);
                return;
            }
            ctx.clearRect(0, 0, W, H);

            // Auto gentle fireworks
            if (now >= nextAuto) {
                launchRocket();
                nextAuto = now + (partyMode ? 650 + Math.random() * 650 : 2800 + Math.random() * 2400);
            }

            // Drifting golden bokeh / confetti specks
            for (var c = 0; c < confetti.length; c++) {
                var cf = confetti[c];
                cf.x += cf.vx + Math.sin(now * 0.001 + c) * 0.18;
                cf.y += cf.vy;
                cf.rot += cf.vr;
                if (cf.y > H + 12) { cf.y = -10; cf.x = Math.random() * W; }
                if (cf.x < -12) cf.x = W + 10;
                if (cf.x > W + 12) cf.x = -10;

                ctx.save();
                ctx.translate(cf.x, cf.y);
                ctx.rotate(cf.rot);
                ctx.globalAlpha = cf.a;
                ctx.fillStyle = cf.col;
                ctx.fillRect(-cf.r, -cf.r * 0.45, cf.r * 2, cf.r * 0.9);
                ctx.restore();
            }

            // Rockets
            for (var r = rockets.length - 1; r >= 0; r--) {
                var rk = rockets[r];
                rk.trail.push([rk.x, rk.y]);
                if (rk.trail.length > 8) rk.trail.shift();
                rk.x += rk.vx;
                rk.y += rk.vy;
                rk.vy += 0.075;

                if (rk.trail.length > 1) {
                    ctx.beginPath();
                    ctx.moveTo(rk.trail[0][0], rk.trail[0][1]);
                    for (var t = 1; t < rk.trail.length; t++) {
                        ctx.lineTo(rk.trail[t][0], rk.trail[t][1]);
                    }
                    ctx.strokeStyle = rk.col;
                    ctx.globalAlpha = 0.55;
                    ctx.lineWidth = 2;
                    ctx.stroke();
                }

                ctx.beginPath();
                ctx.arc(rk.x, rk.y, 2.3, 0, Math.PI * 2);
                ctx.fillStyle = '#fff8e1';
                ctx.globalAlpha = 0.95;
                ctx.fill();

                if (rk.y <= rk.targetY || rk.vy >= -0.6) {
                    explode(rk.x, rk.y, rk.col);
                    rockets.splice(r, 1);
                }
            }

            // Sparks
            ctx.lineCap = 'round';
            for (var s = sparks.length - 1; s >= 0; s--) {
                var sp = sparks[s];
                sp.px = sp.x;
                sp.py = sp.y;
                sp.vx *= 0.968;
                sp.vy = sp.vy * 0.968 + 0.055;
                sp.x += sp.vx;
                sp.y += sp.vy;
                sp.life -= sp.decay;

                if (sp.life <= 0) {
                    sparks.splice(s, 1);
                    continue;
                }

                ctx.globalAlpha = Math.max(0, sp.life);
                ctx.strokeStyle = sp.col;
                ctx.lineWidth = sp.size * sp.life + 0.4;
                ctx.beginPath();
                ctx.moveTo(sp.px, sp.py);
                ctx.lineTo(sp.x, sp.y);
                ctx.stroke();
            }
            ctx.globalAlpha = 1;
        }

        resize();
        seedConfetti();
        window.addEventListener('resize', function () {
            resize();
            seedConfetti();
        }, { passive: true });

        // First celebratory welcome burst shortly after load
        setTimeout(function () {
            salvo(3);
            nextAuto = performance.now() + 2600;
        }, 900);

        raf = requestAnimationFrame(tick);

        // Clicking empty backdrop launches a subtle firework burst
        document.addEventListener('pointerdown', function (e) {
            if (isReduced()) return;
            if (e.target.closest('a, button, input, .card, .banner, .jp-card, #sfxBtn')) return;
            burstAt(e.clientX, e.clientY);
        }, { passive: true });

        return {
            burst: burstAt,
            salvo: salvo,
            setParty: function (on) {
                partyMode = !!on;
                if (partyMode) nextAuto = performance.now() + 200;
            }
        };
    })();

    /* ---------- 6. Live Clock & 3D Countdown Engine ---------- */
    var heroEl = $('#nyHero');
    var cdEls = {
        d: $('#nyDays'),
        h: $('#nyHours'),
        m: $('#nyMins'),
        s: $('#nySecs')
    };
    var unitBoxes = {
        d: cdEls.d && cdEls.d.parentElement,
        h: cdEls.h && cdEls.h.parentElement,
        m: cdEls.m && cdEls.m.parentElement,
        s: cdEls.s && cdEls.s.parentElement
    };
    var prevVals = { d: '', h: '', m: '', s: '' };
    var previewCelebrate = false;
    var celebratedOnce = false;

    function setUnit(key, val) {
        var el = cdEls[key];
        var box = unitBoxes[key];
        if (!el) return;
        if (prevVals[key] !== val) {
            el.textContent = val;
            if (prevVals[key] !== '' && box && !isReduced()) {
                box.classList.remove('tick');
                void box.offsetWidth;
                box.classList.add('tick');
            }
            prevVals[key] = val;
        }
    }

    function getTzLabel() {
        try {
            var parts = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' }).formatToParts(new Date());
            for (var i = 0; i < parts.length; i++) {
                if (parts[i].type === 'timeZoneName') return parts[i].value;
            }
        } catch (_) {}
        return 'LOCAL';
    }

    var tzEl = $('#nyTz');
    if (tzEl) tzEl.textContent = getTzLabel();

    function updateClock() {
        var now = new Date();
        var h24 = now.getHours();
        var ampm = h24 >= 12 ? 'PM' : 'AM';
        var h12 = h24 % 12 || 12;
        var timeStr = pad(h12) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds());
        var shortTime = pad(h12) + ':' + pad(now.getMinutes()) + ' ' + ampm;

        var dateStr = now.toLocaleDateString(undefined, {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        });

        var mainDigits = $('#nyClockDigits');
        if (mainDigits) {
            mainDigits.innerHTML = timeStr + '<span class="ny-clock-ampm">' + ampm + '</span>';
        }
        var mainDate = $('#nyClockDate');
        if (mainDate) mainDate.textContent = dateStr;

        var sideTime = $('#nySideTime');
        if (sideTime) sideTime.textContent = timeStr + ' ' + ampm;
        var sideDate = $('#nySideDate');
        if (sideDate) sideDate.textContent = dateStr;

        var mobTime = $('#nyMobileClock');
        if (mobTime) mobTime.textContent = shortTime;

        // Year progress toward 2027
        var totalYear = TARGET_DATE.getTime() - YEAR_START.getTime();
        var elapsed = Math.max(0, Math.min(totalYear, now.getTime() - YEAR_START.getTime()));
        var pct = (elapsed / totalYear) * 100;
        var bar = $('#nyProgressBar');
        var pctText = $('#nyProgressPct');
        if (bar) bar.style.width = pct.toFixed(2) + '%';
        if (pctText) pctText.textContent = (pct >= 100 ? '100.00' : pct.toFixed(2)) + '% complete';

        // Countdown calculation
        var diff = TARGET_DATE.getTime() - now.getTime();
        var celebrating = previewCelebrate || diff <= 0;

        if (heroEl) heroEl.classList.toggle('celebrating', celebrating);
        FX.setParty(celebrating);

        if (celebrating) {
            if (!celebratedOnce && diff <= 0) {
                celebratedOnce = true;
                FX.salvo(7);
                playSparkSound();
            }
            return;
        }

        var secTotal = Math.floor(diff / 1000);
        var d = Math.floor(secTotal / 86400);
        var h = Math.floor((secTotal % 86400) / 3600);
        var m = Math.floor((secTotal % 3600) / 60);
        var s = secTotal % 60;

        setUnit('d', pad(d));
        setUnit('h', pad(h));
        setUnit('m', pad(m));
        setUnit('s', pad(s));
    }

    updateClock();
    setInterval(updateClock, 1000);

    /* ---------- 7. Interactive Buttons ---------- */
    var fireBtn = $('#nyFireBtn');
    if (fireBtn) {
        fireBtn.addEventListener('click', function () {
            FX.salvo(6);
            playSparkSound();
            var t = $('#toast');
            if (t) {
                t.textContent = '✨ Happy New Year 2027!';
                t.classList.add('show');
                clearTimeout(fireBtn._tt);
                fireBtn._tt = setTimeout(function () { t.classList.remove('show'); }, 2200);
            }
        });
    }

    var prevBtn = $('#nyPreviewBtn');
    if (prevBtn) {
        prevBtn.addEventListener('click', function () {
            previewCelebrate = !previewCelebrate;
            prevBtn.classList.toggle('active', previewCelebrate);
            prevBtn.innerHTML = previewCelebrate
                ? '<i class="ri-timer-line"></i> Back to Countdown'
                : '<i class="ri-magic-line"></i> Preview 2027';
            updateClock();
            if (previewCelebrate) {
                FX.salvo(6);
                playSparkSound();
            }
        });
    }
})();
