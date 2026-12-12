(function() {
    'use strict';
    var APPS = window.APPS || [];
    var WA = 'https://whatsapp.com/channel/0029Vb9HMKTJf05TqvWPpc0k';
    var $ = function(s, r) {
        return (r || document).querySelector(s);
    };
    var $$ = function(s, r) {
        return Array.prototype.slice.call((r || document).querySelectorAll(s));
    };
    var root = document.documentElement;
    var RMQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : {
        matches: false
    };
    var FINEQ = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)') : {
        matches: false
    };

    function RM() {
        return !!RMQ.matches;
    }

    function clamp(v, a, b) {
        return v < a ? a : (v > b ? b : v);
    }

    /* =========================================================
       SOUND FX — tiny Web Audio synth (no audio files needed).
       Browsers keep audio locked until the first tap / key, so the
       engine unlocks on the first gesture. The round speaker button
       (bottom-right) turns sound on/off and is remembered.
       ========================================================= */
    var SFX = (function() {
        var ctx = null,
            master = null,
            noise = null;
        var on = true,
            gestureSeen = false,
            skipIntent = false,
            consume = false,
            introHeard = false,
            introDone = false,
            stung = false,
            introPending = false,
            introT0 = 0,
            timers = [],
            last = {};
        try {
            on = localStorage.getItem('uvx-sfx') !== '0';
        } catch (_) {}
        var btn = document.getElementById('sfxBtn');
        var N = [523.25, 587.33, 659.25, 783.99, 880, 987.77, 1174.66, 1318.51]; // pentatonic for title letters
        var GAP = {
            tick: 30,
            hover: 110,
            key: 35,
            card: 25,
            tap: 40,
            page: 220,
            thud: 150,
            filter: 90,
            toast: 200
        };

        var cbs = [];

        function running() {
            return !!(ctx && ctx.state === 'running');
        }

        function flush() {
            cbs.splice(0).forEach(function(f) {
                try {
                    f();
                } catch (_) {}
            });
        }

        function setBtn() {
            if (!btn) return;
            btn.classList.toggle('off', !on);
            btn.classList.toggle('locked', on && !running());
            btn.setAttribute('aria-pressed', on ? 'true' : 'false');
            btn.setAttribute('aria-label', on ? 'Sound on' : 'Sound off');
            btn.innerHTML = '<i class="' + (on ? 'ri-volume-up-fill' : 'ri-volume-mute-fill') + '"></i>';
        }

        function init() {
            if (ctx) return ctx;
            var C = window.AudioContext || window.webkitAudioContext;
            if (!C) return null;
            try {
                ctx = new C();
            } catch (_) {
                ctx = null;
                return null;
            }
            master = ctx.createGain();
            master.gain.value = 0.6;
            var comp = ctx.createDynamicsCompressor();
            master.connect(comp);
            comp.connect(ctx.destination);
            var len = ctx.sampleRate * 2,
                b = ctx.createBuffer(1, len, ctx.sampleRate),
                d = b.getChannelData(0);
            for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
            noise = b;
            ctx.onstatechange = function() {
                setBtn();
                if (running()) {
                    flush();
                    tryIntro();
                }
            };
            return ctx;
        }

        /* ---- synth helpers ---- */
        function env(g, t, a, d, v) {
            var p = g.gain;
            p.setValueAtTime(0.0001, t);
            p.exponentialRampToValueAtTime(Math.max(v, 0.0002), t + a);
            p.exponentialRampToValueAtTime(0.0001, t + a + d);
        }

        function osc(type, f1, f2, t, a, d, v) {
            var o = ctx.createOscillator(),
                g = ctx.createGain();
            o.type = type;
            o.frequency.setValueAtTime(f1, t);
            if (f2 && f2 !== f1) o.frequency.exponentialRampToValueAtTime(f2, t + a + d);
            env(g, t, a, d, v);
            o.connect(g);
            g.connect(master);
            o.start(t);
            o.stop(t + a + d + 0.05);
        }

        function nz(t, a, d, v, type, f1, f2, q) {
            var s = ctx.createBufferSource(),
                f = ctx.createBiquadFilter(),
                g = ctx.createGain();
            s.buffer = noise;
            f.type = type;
            f.Q.value = q || 1;
            f.frequency.setValueAtTime(f1, t);
            if (f2 && f2 !== f1) f.frequency.exponentialRampToValueAtTime(f2, t + a + d);
            env(g, t, a, d, v);
            s.connect(f);
            f.connect(g);
            g.connect(master);
            s.start(t, Math.random() * 0.5);
            s.stop(t + a + d + 0.05);
        }

        function pad(f, t, a, d, v, f1, f2, rise) {
            var g = ctx.createGain(),
                lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.Q.value = 3;
            lp.frequency.setValueAtTime(f1, t);
            lp.frequency.exponentialRampToValueAtTime(f2, t + a + d * 0.5);
            env(g, t, a, d, v);
            lp.connect(g);
            g.connect(master);
            [-8, 8].forEach(function(c) {
                var o = ctx.createOscillator();
                o.type = 'sawtooth';
                o.detune.value = c;
                o.frequency.setValueAtTime(f, t);
                o.frequency.exponentialRampToValueAtTime(f * (rise || 1.3), t + a + d);
                o.connect(lp);
                o.start(t);
                o.stop(t + a + d + 0.05);
            });
        }

        /* ---- the sounds ---- */
        var S = {
            // — opening —
            whoosh: function(t) { // logo spins in
                nz(t, 0.5, 0.65, 0.3, 'bandpass', 250, 3200, 1.1);
                osc('sine', 140, 520, t, 0.4, 0.7, 0.1);
            },
            boom: function(t) { // flash burst
                osc('sine', 95, 34, t, 0.004, 0.95, 0.7);
                nz(t, 0.003, 0.35, 0.25, 'lowpass', 900, 120, 0.8);
            },
            zing: function(t) { // light streak
                osc('sine', 1100, 3400, t, 0.05, 0.9, 0.07);
                osc('sine', 1650, 5100, t + 0.04, 0.05, 0.85, 0.035);
                nz(t, 0.1, 0.9, 0.06, 'highpass', 4500, 9500, 0.6);
            },
            letter: function(t, k) { // title letters pop in
                var f = N[(k || 0) % N.length];
                osc('triangle', f, 0, t, 0.003, 0.22, 0.11);
                osc('sine', f * 2, 0, t, 0.003, 0.12, 0.04);
                osc('sine', 4800 + (k || 0) * 150, 0, t, 0.001, 0.05, 0.03);
                nz(t, 0.001, 0.012, 0.04, 'highpass', 5000, 5000, 0.7);
            },
            chime: function(t) { // tagline appears
                osc('sine', 1318.51, 0, t, 0.01, 1.3, 0.1);
                osc('sine', 1975.53, 0, t + 0.03, 0.01, 1.2, 0.06);
                osc('sine', 2637.02, 0, t + 0.06, 0.01, 1.0, 0.035);
            },
            out: function(t) { // splash leaves
                nz(t, 0.25, 0.5, 0.22, 'bandpass', 500, 5200, 1);
                osc('sine', 330, 990, t, 0.2, 0.5, 0.08);
                [523.25, 659.25, 783.99, 1046.5].forEach(function(f, i) {
                    osc('triangle', f, 0, t + 0.12 + i * 0.07, 0.004, 0.45, 0.07);
                });
            },
            aura: function(t) { // energy charging up behind the logo
                pad(110, t, 1.0, 0.8, 0.07, 200, 2600, 1.35);
                pad(165, t + 0.1, 0.9, 0.7, 0.05, 300, 3200, 1.3);
                osc('sine', 48, 96, t, 0.95, 0.75, 0.32);
                nz(t, 0.9, 0.7, 0.12, 'bandpass', 300, 1800, 0.8);
            },
            draw: function(t) { // katana pulled from the sheath
                nz(t, 0.3, 0.25, 0.12, 'bandpass', 1800, 5200, 6);
                nz(t + 0.05, 0.25, 0.3, 0.07, 'bandpass', 3000, 8500, 10);
            },
            slash: function(t) { // katana cut + metal ring
                nz(t, 0.015, 0.2, 0.5, 'bandpass', 900, 7500, 2.2);
                nz(t, 0.01, 0.12, 0.22, 'highpass', 6000, 9000, 0.8);
                osc('square', 4300, 0, t, 0.001, 0.03, 0.05);
                [2850, 4130, 5980, 7700].forEach(function(f, i) {
                    osc('sine', f, 0, t + 0.02, 0.002, 1.1 - i * 0.15, [0.06, 0.045, 0.03, 0.02][i]);
                });
                nz(t + 0.18, 0.15, 0.5, 0.08, 'bandpass', 2500, 9000, 9);
            },
            slashB: function(t) { // quick return cut
                nz(t, 0.01, 0.14, 0.35, 'bandpass', 7000, 900, 2.2);
                osc('square', 3600, 0, t, 0.001, 0.025, 0.04);
            },
            fire: function(t) { // flame ignites: burst, roar, crackle
                nz(t, 0.02, 0.7, 0.38, 'bandpass', 250, 1600, 0.7);
                nz(t + 0.05, 0.35, 1.1, 0.2, 'lowpass', 700, 380, 0.6);
                for (var i = 0; i < 16; i++) {
                    nz(t + 0.1 + Math.random() * 1.3, 0.001, 0.008 + Math.random() * 0.02, 0.05 + Math.random() * 0.1, 'highpass', 2200 + Math.random() * 3500, 0, 0.8);
                }
            },
            sting: function(t) { // short version, used if the opening itself was blocked from playing
                S.boom(t);
                S.fire(t);
                S.slash(t + 0.05);
                S.chime(t + 0.35);
            },
            // — UI —
            tick: function(t) {
                osc('sine', 1900, 1100, t, 0.002, 0.035, 0.1);
                nz(t, 0.001, 0.02, 0.05, 'highpass', 3000, 3000, 0.7);
            },
            tap: function(t) {
                osc('sine', 240, 120, t, 0.002, 0.07, 0.22);
                nz(t, 0.001, 0.03, 0.08, 'lowpass', 1800, 900, 0.7);
            },
            hover: function(t) {
                osc('sine', 1400, 1700, t, 0.004, 0.05, 0.035);
            },
            key: function(t, v) {
                osc('triangle', 900 + (v || 0) * 60, 700, t, 0.002, 0.04, 0.06);
            },
            filter: function(t) {
                nz(t, 0.04, 0.15, 0.1, 'bandpass', 900, 2600, 1.2);
            },
            swipe: function(t) {
                nz(t, 0.08, 0.3, 0.14, 'bandpass', 500, 2200, 1);
            },
            toast: function(t) {
                osc('sine', 880, 0, t, 0.004, 0.09, 0.08);
                osc('sine', 1320, 0, t + 0.07, 0.004, 0.12, 0.07);
            },
            card: function(t, i) { // cards cascade in
                osc('sine', 700 + (i || 0) * 70, 0, t, 0.003, 0.07, 0.04);
            },
            cnt: function(t, i) { // numbers counting up
                osc('sine', 800 + (i || 0) * 90, 0, t, 0.002, 0.05, 0.05);
            },
            // — 3D book —
            page: function(t, v) { // paper swish
                v = v || 1;
                var d = 0.85;
                nz(t, d * 0.35, d * 0.65, 0.26 * v, 'bandpass', 1100, 3200, 0.9);
                nz(t + 0.05, 0.1, 0.35, 0.1 * v, 'highpass', 2500, 6000, 0.7);
            },
            thud: function(t, v) { // page lands
                v = v || 1;
                osc('sine', 130, 70, t, 0.003, 0.14, 0.22 * v);
                nz(t, 0.001, 0.06, 0.08 * v, 'lowpass', 1500, 600, 0.7);
            },
            // — shared-element flight —
            fly: function(t) {
                nz(t, 0.18, 0.45, 0.2, 'bandpass', 350, 2400, 1.3);
                osc('sine', 260, 780, t, 0.15, 0.5, 0.07);
            },
            flyBack: function(t) {
                nz(t, 0.18, 0.4, 0.18, 'bandpass', 2200, 320, 1.3);
                osc('sine', 700, 240, t, 0.12, 0.5, 0.06);
            },
            land: function(t) {
                osc('sine', 560, 230, t, 0.003, 0.12, 0.28);
                osc('sine', 1568, 0, t + 0.02, 0.004, 0.5, 0.05);
                nz(t, 0.001, 0.05, 0.08, 'lowpass', 2500, 900, 0.7);
            },
            // — popup —
            popOpen: function(t) {
                nz(t, 0.1, 0.3, 0.12, 'bandpass', 500, 3000, 1);
                [523.25, 659.25, 783.99].forEach(function(f, i) {
                    osc('triangle', f, 0, t + 0.04 + i * 0.08, 0.004, 0.4, 0.09);
                });
            },
            popClose: function(t) {
                osc('sine', 660, 330, t, 0.004, 0.16, 0.12);
                nz(t, 0.05, 0.2, 0.08, 'bandpass', 2500, 500, 1);
            },
            sparkle: function(t) { // rating stars fill
                [1568, 1976, 2349, 3136].forEach(function(f, i) {
                    osc('triangle', f, 0, t + i * 0.07, 0.003, 0.3, 0.05);
                });
            }
        };

        /* ---- running a sound (handles the "locked until tap" case) ---- */
        function run(fn) {
            if (!on) return;
            if (!ctx && !init()) return;
            if (ctx.state === 'running') {
                fn();
                return;
            }
            if (!gestureSeen) return;
            var ts = Date.now();
            ctx.resume().then(function() {
                if (Date.now() - ts < 500 && ctx.state === 'running') fn();
            }).catch(function() {});
        }

        function play(name, a, b) {
            if (!S[name]) return;
            var now = Date.now();
            if (GAP[name] && now - (last[name] || 0) < GAP[name]) return;
            last[name] = now;
            run(function() {
                S[name](ctx.currentTime + 0.005, a, b);
            });
        }

        function later(name, ms, a, b) {
            timers.push(setTimeout(function() {
                play(name, a, b);
            }, ms));
        }

        /* ---- opening sequence (timed to the splash CSS animation) ---- */
        function introEvents() {
            var L = [
                [0.0, 'aura'], // energy builds while the logo spins in
                [0.05, 'whoosh'],
                [0.18, 'draw'], // blade drawn
                [0.45, 'boom'], // flash
                [0.45, 'fire'], // flames ignite
                [0.5, 'slash'], // light streak = katana cut
                [0.55, 'zing'],
                [0.6, 'slashB']
            ];
            for (var k = 0; k < 8; k++) L.push([0.7 + k * 0.06, 'letter', k]);
            L.push([1.25, 'chime']);
            return L;
        }

        function tryIntro() {
            if (!introPending || skipIntent || !on || !running()) return;
            introPending = false;
            var el = (performance.now() - introT0) / 1000;
            introEvents().forEach(function(e) {
                var dt = e[0] - el;
                if (dt < -0.05) return; // already past
                introHeard = true;
                later(e[1], Math.max(0, dt * 1000), e[2]);
            });
        }

        function intro() {
            introT0 = performance.now();
            introPending = true;
            skipIntent = false;
            tryIntro();
        }

        function introStop() {
            introPending = false;
            introDone = true;
            timers.forEach(clearTimeout);
            timers = [];
        }

        function count() {
            var t = 450;
            for (var i = 0; i < 9; i++) {
                later('cnt', t, i);
                t += 70 + i * 14;
            }
        }

        /* ---- unlock on first user gesture ---- */
        var GEV = ['pointerdown', 'pointerup', 'mousedown', 'touchend', 'click', 'keydown'];

        function unlocked() {
            if (!running()) return;
            setBtn();
            flush();
            tryIntro();
            // opening already finished in silence (browser blocked audio): give the user the katana + fire hit on the first tap
            if (introDone && !introHeard && !stung) {
                stung = true;
                play('sting');
            }
            GEV.forEach(function(n) {
                document.removeEventListener(n, gesture, true);
            });
        }

        function gesture(e) {
            var t = e.target;
            if (t && t.closest && t.closest('#sfxBtn')) return;
            if (e.type === 'keydown') {
                if (e.key === 'Escape' || e.key === 'Enter') skipIntent = true;
            } else if (!running() && introPending && t && t.closest && t.closest('#splash')) consume = true;
            gestureSeen = true;
            if (!on) return;
            if (!init()) return;
            if (ctx.state !== 'running') ctx.resume().then(unlocked).catch(function() {});
            else unlocked();
        }
        GEV.forEach(function(n) {
            document.addEventListener(n, gesture, true);
        });

        if (btn) btn.addEventListener('click', function(e) {
            e.stopPropagation();
            gestureSeen = true;
            if (on && !running()) { // first tap just unlocks (and starts the opening if it is still playing)
                if (init()) ctx.resume().then(function() {
                    unlocked();
                    play('tick');
                }).catch(function() {});
                return;
            }
            on = !on;
            try {
                localStorage.setItem('uvx-sfx', on ? '1' : '0');
            } catch (_) {}
            setBtn();
            if (on && init()) ctx.resume().then(function() {
                unlocked();
                play('tick');
            }).catch(function() {});
        });

        document.addEventListener('visibilitychange', function() {
            if (!ctx) return;
            if (document.hidden) {
                if (ctx.state === 'running') ctx.suspend().catch(function() {});
            } else if (on && gestureSeen && ctx.state === 'suspended') ctx.resume().catch(function() {});
        });

        // used by the "tap to enter" screen
        function unlock() {
            gestureSeen = true;
            if (!on || !init()) return Promise.resolve();
            if (running()) {
                unlocked();
                return Promise.resolve();
            }
            return ctx.resume().then(unlocked).catch(function() {});
        }

        init(); // may start already "running" if the browser allows autoplay (e.g. installed app)
        setBtn();
        return {
            locked: function() {
                return on && !running();
            },
            consumeTap: function() {
                var c = consume;
                consume = false;
                return c;
            },
            unlock: unlock,
            onRunning: function(f) {
                cbs.push(f);
            },
            play: play,
            later: later,
            count: count,
            intro: intro,
            introStop: introStop
        };
    })();

    /* ---------- device capability: simplify expensive effects on weak devices ---------- */
    var qs = location.search;
    var lite = (function() {
        if (/[?&]lite=1/.test(qs)) return true;
        if (/[?&]lite=0/.test(qs)) return false;
        var n = navigator,
            c = n.connection || {};
        return !!((n.deviceMemory && n.deviceMemory <= 3) || (n.hardwareConcurrency && n.hardwareConcurrency <= 3) || c.saveData);
    })();
    if (lite) root.classList.add('lite');

    // runtime frame-rate probe: if the device really struggles, drop to lite mode
    (function probe() {
        if (/[?&]lite=/.test(qs) || !window.requestAnimationFrame) return;
        var n = 0,
            sum = 0,
            last = 0,
            t0 = 0;

        function f(now) {
            if (!t0) t0 = now;
            if (last && !document.hidden) {
                sum += now - last;
                n++;
            }
            last = now;
            if (now - t0 < 1700) requestAnimationFrame(f);
            else if (n > 25 && sum / n > 42) {
                lite = true;
                root.classList.add('lite');
            }
        }
        requestAnimationFrame(f);
    })();

    var TABS = [{
        key: 'all',
        label: 'Apps',
        on: 'ri-apps-2-fill',
        off: 'ri-apps-2-line'
    }];
    var BANNERS = [{
            "id": "uvstudyx",
            "tag": "Featured App",
            "title": "UVstudyX BOOKS",
            "sub": "Explore Uvstudyx Books on UVstudyX."
        },
        {
            "id": "pw",
            "tag": "Featured App",
            "title": "PHYSICS WALLAH",
            "sub": "Explore Physics Wallah on UVstudyX."
        },
        {
            "id": "pwbooks",
            "tag": "Featured App",
            "title": "PW DIGITAL BOOKS",
            "sub": "Explore Pw Digital Books on UVstudyX."
        },
        {
            "id": "pi",
            "tag": "Featured App",
            "title": "PI",
            "sub": "Explore Pi on UVstudyX."
        },
        {
            "id": "nt",
            "tag": "Featured App",
            "title": "NEXT TOPPER",
            "sub": "Explore Next Topper on UVstudyX."
        },
        {
            "id": "mj",
            "tag": "Featured App",
            "title": "MISSION JEET",
            "sub": "Explore Mission Jeet on UVstudyX."
        },
        {
            "id": "un",
            "tag": "Featured App",
            "title": "UNACADEMY",
            "sub": "Explore Unacademy on UVstudyX."
        },
        {
            "id": "unoffline",
            "tag": "Featured App",
            "title": "UNACADEMY OFFLINE",
            "sub": "Explore Unacademy Offline on UVstudyX."
        },
        {
            "id": "table",
            "tag": "Featured App",
            "title": "PERIODIC TABLE",
            "sub": "Explore Periodic Table on UVstudyX."
        },
        {
            "id": "sf",
            "tag": "Featured App",
            "title": "SCIENCE AND FUN",
            "sub": "Explore Science And Fun on UVstudyX."
        },
        {
            "id": "rwa",
            "tag": "Featured App",
            "title": "ROJGAR WITH ANKIT",
            "sub": "Explore Rojgar With Ankit on UVstudyX."
        },
        {
            "id": "padhle",
            "tag": "Featured App",
            "title": "PADHLE AKSHAY",
            "sub": "Explore Padhle Akshay on UVstudyX."
        }
    ];
    var ABOUT = {};

    var state = {
        tab: 'all',
        q: '',
        slide: 0,
        timer: null
    };

    // view state: routing, shared-element source, saved scroll
    var V = {
        mode: null,
        homeY: 0,
        src: null,
        flight: null,
        ready: false,
        deferEnter: null,
        fromHome: false
    };

    function byId(id) {
        return APPS.filter(function(a) {
            return a.id === id;
        })[0];
    }

    function esc(s) {
        return String(s).replace(/[&<>"]/g, function(c) {
            return {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;'
            }[c];
        });
    }

    function toast(msg) {
        var t = $('#toast');
        t.textContent = msg;
        t.classList.add('show');
        clearTimeout(toast.t);
        toast.t = setTimeout(function() {
            t.classList.remove('show');
        }, 2200);
    }

    function iconHTML(a, cls) {
        cls = cls || '';
        if (a.icon) return '<img class="app-ico ' + cls + '" src="' + a.icon + '" alt="" loading="lazy" decoding="async" width="68" height="68">';
        var ri = a.ri || 'ri-book-open-fill';
        return '<div class="app-ico ph ' + cls + '" style="--c:' + a.color + '"><i class="' + ri + '"></i></div>';
    }

    function aboutText(a) {
        if (ABOUT[a.id]) return ABOUT[a.id];
        return a.name.split(' ').map(function(w) {
                return w.length <= 3 ? w : w.charAt(0) + w.slice(1).toLowerCase();
            }).join(' ') +
            ' on 𝑼𝑽𝒔𝒕𝒖𝒅𝒚𝑿 brings its batches, lectures and notes together in one fast, free web app. Pick a batch, start the lecture and keep every note a tap away. It works on phone and desktop, and you can install it to your home screen for a full-screen experience.';
    }

    /* =========================================================
       REVEAL ON SCROLL (one-shot IntersectionObserver)
       ========================================================= */
    var io = null;
    var revealOn = false;

    function onReveal(entries) {
        var vis = entries.filter(function(e) {
            return e.isIntersecting;
        }).sort(function(a, b) {
            return a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left;
        });
        vis.forEach(function(e, i) {
            var t = e.target;
            t.style.setProperty('--d', (Math.min(i, 9) * (t.classList.contains('card') ? 55 : 80)) + 'ms');
            t.classList.add('in');
            if (i < 6 && t.classList.contains('card')) SFX.later('card', i * 55, i);
            io.unobserve(t);
            if (t.id === 'banner') Book.intro();
        });
    }

    function watch(el) {
        if (!el) return;
        el.classList.add('rv');
        if (!revealOn) return; // started after the splash
        if (io) io.observe(el);
        else el.classList.add('in');
    }

    function startReveals() {
        revealOn = true;
        if ('IntersectionObserver' in window) {
            io = new IntersectionObserver(onReveal, {
                threshold: 0.12,
                rootMargin: '0px 0px -4% 0px'
            });
            $$('.rv').forEach(function(el) {
                if (!el.classList.contains('in')) io.observe(el);
            });
        } else {
            $$('.rv').forEach(function(el) {
                el.classList.add('in');
            });
            Book.intro();
        }
    }

    /* ---------- tabs ---------- */
    function renderTabs() {
        var html = TABS.map(function(t) {
            var on = state.tab === t.key;
            return '<button class="tab' + (on ? ' on' : '') + '" data-tab="' + t.key + '"><i class="' + (on ? t.on : t.off) + '"></i>' + t.label + '</button>';
        }).join('');
        if ($('.tabbar')) $('.tabbar').innerHTML = html;
        $('.sidenav').innerHTML = html + '<div class="side-app-list" id="sideAppList"></div>';
        renderSideApps();
        $$('[data-tab]').forEach(function(b) {
            b.onclick = function() {
                state.tab = b.getAttribute('data-tab');
                if (location.hash !== '#/') location.hash = '#/';
                renderTabs();
                renderList();
            };
        });
    }

    /* ---------- desktop sidebar app list ---------- */
    function renderSideApps() {
        var host = $('#sideAppList');
        if (!host) return;

        var q = state.q.trim().toLowerCase();
        var apps = APPS.filter(function(a) {
            return !q ||
                String(a.name || '').toLowerCase().indexOf(q) > -1 ||
                String(a.cat || '').toLowerCase().indexOf(q) > -1;
        });

        host.innerHTML = apps.map(function(a) {
            return '<button type="button" class="side-app" data-side-app="' + esc(a.id) + '">' +
                iconHTML(a, 'side-app-ico') +
                '<span>' + esc(a.name) + '</span>' +
                '</button>';
        }).join('');

        $$('[data-side-app]', host).forEach(function(b) {
            b.onclick = function() {
                gotoApp(b.getAttribute('data-side-app'), $('.side-app-ico', b));
            };
        });
    }

    function gotoApp(id, srcEl) {
        V.src = srcEl || null;
        location.hash = '#/app/' + id;
    }

    /* =========================================================
       BANNER — 3D BOOK
       One progress value p (0..1) drives every way of turning a
       page: autoplay, finger/mouse drag, dots and keyboard.
       ========================================================= */
    var Book = {
        el: null,
        stage: null,
        items: [],
        n: 0,
        cur: 0,
        tgt: 0,
        dir: 1,
        els: [],
        leaves: [],
        busy: false,
        p: 0,
        raf: 0,
        timer: 0,
        hover: false,
        visible: false,
        fade: false,
        turn: null,
        under: null,
        lw: 340,
        drag: null,
        noClick: 0,
        introDone: false
    };
    var AUTO_MS = 4800;
    var BEND = 9; // degrees of curl per hinge

    function pageHTML(b, a, k) {
        var big = a.icon ?
            '<img class="big" src="' + a.icon + '" alt="" decoding="async">' :
            '<div class="big app-ico ph" style="--c:' + a.color + ';font-size:90px"><i class="' + (a.ri || 'ri-book-open-fill') + '"></i></div>';
        return '<div class="pg" aria-hidden="true">' + big +
            '<div class="tx"><span class="tag">' + esc(b.tag) + '</span><h3>' + esc(b.title) + '</h3><p>' + esc(b.sub) + '</p></div></div>';
    }

    function renderBanner() {
        var items = BANNERS.filter(function(b) {
            return byId(b.id);
        });
        Book.items = items;
        Book.n = items.length;
        Book.el = $('#banner');
        Book.stage = $('.slides');
        $('.slides').innerHTML = items.map(function(b, i) {
            var a = byId(b.id);
            return '<div class="slide leaf' + (i === 0 ? ' on cur' : '') + '" data-id="' + a.id + '" style="--c:' + a.color + '" role="link" tabindex="' + (i === 0 ? 0 : -1) + '" aria-label="' + esc(b.title) + '"></div>';
        }).join('');
        $('.dots').innerHTML = items.map(function(_, i) {
            return '<i' + (i === 0 ? ' class="on"' : '') + ' data-i="' + i + '"></i>';
        }).join('');
        Book.els = $$('.slide');
        Book.leaves = [];
        state.n = items.length;
        state.slide = 0;
        Book.cur = 0;
        buildLeaf(0);
        idle(function() {
            buildLeaf(1 % Math.max(1, Book.n));
        });
        bindBook();
        measure();
        watch(Book.el);
    }

    function idle(fn) {
        if (window.requestIdleCallback) requestIdleCallback(fn, {
            timeout: 1500
        });
        else setTimeout(fn, 250);
    }

    function buildLeaf(i) {
        if (i < 0 || i >= Book.n) return null;
        if (Book.leaves[i]) return Book.leaves[i];
        var el = Book.els[i],
            b = Book.items[i],
            a = byId(b.id);
        var n = lite ? 1 : 4,
            h = '',
            c = '',
            k;
        for (k = 0; k < n; k++) {
            h += '<div class="seg' + (k === n - 1 ? ' last' : '') + '" style="--k:' + k + '">' +
                '<div class="fr">' + pageHTML(b, a, k) + '<i class="sh"></i><i class="gl"></i></div>' +
                '<div class="bk"><i class="sh"></i><i class="gl"></i></div>';
            c += '</div>';
        }
        el.style.setProperty('--n', n);
        el.innerHTML = h + '<i class="edge"></i>' + c + '<i class="amb"></i><i class="cast"></i>';
        var segs = $$('.seg', el).map(function(s) {
            return {
                el: s,
                fr: s.children[0],
                bk: s.children[1]
            };
        });
        // the free-edge strip belongs on the last hinge
        var edge = $('.edge', el);
        if (edge && segs.length) segs[segs.length - 1].el.appendChild(edge);
        var L = {
            el: el,
            segs: segs,
            amb: $('.amb', el),
            cast: $('.cast', el)
        };
        Book.leaves[i] = L;
        return L;
    }

    function measure() {
        if (!Book.el) return;
        var w = Book.el.clientWidth;
        if (w > 0) {
            Book.lw = w;
            Book.el.style.setProperty('--lw', w + 'px');
        }
    }

    function resetLeaf(L) {
        if (!L) return;
        var s = L.el.style;
        s.transform = '';
        s.opacity = '';
        s.zIndex = '';
        L.amb.style.opacity = '';
        L.cast.style.opacity = '';
        L.cast.style.transform = '';
        L.segs.forEach(function(g) {
            g.el.style.transform = '';
            ['--s0', '--s1', '--g0', '--g1'].forEach(function(p) {
                g.fr.style.removeProperty(p);
                g.bk.style.removeProperty(p);
            });
        });
        L.el.classList.remove('live', 'under');
    }

    function setDots(i) {
        $$('.dots i').forEach(function(d, k) {
            d.classList.toggle('on', k === i);
        });
    }

    /* ----- lighting + geometry for one frame ----- */
    function fShade(a) {
        return (0.62 * (1 - Math.cos(Math.min(a, 90) * Math.PI / 180))).toFixed(3);
    }

    function bShade(a) {
        return (0.55 * (1 - Math.cos(Math.min(180 - a, 90) * Math.PI / 180))).toFixed(3);
    }

    function glare(a) {
        var d = (a - 38) / 13;
        return (0.34 * Math.exp(-d * d)).toFixed(3);
    }

    function poseTurning(L, q) {
        var th = -180 * q,
            bend = BEND * Math.sin(2 * Math.PI * q),
            n = L.segs.length,
            ang = [],
            i;
        L.el.style.transform = 'rotateY(' + th.toFixed(3) + 'deg)';
        for (i = 0; i < n; i++) ang.push(clamp(Math.abs(th + i * bend), 0, 180));
        for (i = 0; i < n; i++) {
            var g = L.segs[i];
            if (i > 0) g.el.style.transform = 'rotateY(' + bend.toFixed(3) + 'deg)';
            var aL = i ? (ang[i - 1] + ang[i]) / 2 : ang[0];
            var aR = i < n - 1 ? (ang[i] + ang[i + 1]) / 2 : ang[i];
            g.fr.style.setProperty('--s0', fShade(aL));
            g.fr.style.setProperty('--s1', fShade(aR));
            g.fr.style.setProperty('--g0', glare(aL));
            g.fr.style.setProperty('--g1', glare(aR));
            g.bk.style.setProperty('--s0', bShade(aR));
            g.bk.style.setProperty('--s1', bShade(aL));
            g.bk.style.setProperty('--g0', (glare(180 - aR) * 0.7).toFixed(3));
            g.bk.style.setProperty('--g1', (glare(180 - aL) * 0.7).toFixed(3));
        }
        L.amb.style.opacity = '0';
        L.cast.style.opacity = '0';
    }

    function poseUnder(L, q) {
        var e = 1 - Math.pow(1 - q, 3);
        L.el.style.transform = 'scale(' + (0.965 + 0.035 * e).toFixed(4) + ')';
        L.amb.style.opacity = (0.2 * Math.sin(Math.PI * q)).toFixed(3);
        // shadow thrown by the turning page's free edge (projected with the same perspective)
        var W = Book.lw,
            P = W * 2.8,
            th = Math.PI * q;
        var s = P / (P - W * Math.sin(th));
        var xs = W / 2 + (W * Math.cos(th) - W / 2) * s;
        L.cast.style.transform = 'translate3d(' + xs.toFixed(1) + 'px,0,0)';
        L.cast.style.opacity = (q < 0.015 || q > 0.985) ? '0' : Math.min(1, Math.sin(Math.PI * q) * 1.8).toFixed(3);
    }

    function pose(p) {
        if (!Book.turn) return;
        if (Book.fade) {
            Book.leaves[Book.cur].el.style.opacity = (1 - p).toFixed(3);
            Book.leaves[Book.tgt].el.style.opacity = p.toFixed(3);
            return;
        }
        // the hinge is on the left edge, so the second half of the rotation happens off-screen:
        // spend most of the time on the visible half-turn, then let the page fall away
        var q = Book.dir > 0 ? Math.pow(p, 1.6) : Math.pow(1 - p, 1.6);
        poseTurning(Book.turn, q);
        poseUnder(Book.under, q);
    }

    function prepare(t, dir) {
        var Lc = buildLeaf(Book.cur),
            Lt = buildLeaf(t);
        Book.tgt = t;
        Book.dir = dir;
        Book.qt = Book.quiet; // autoplay turns are quieter than manual ones
        Book.quiet = false;
        SFX.play('page', Book.qt ? 0.5 : 1);
        Book.busy = true;
        Book.hadFocus = !!(Book.el && Book.el.contains(document.activeElement));
        Book.fade = RM();
        Book.turn = dir > 0 ? Lc : Lt;
        Book.under = dir > 0 ? Lt : Lc;
        measure();
        Lc.el.classList.add('on');
        Lt.el.classList.add('on');
        if (Book.fade) {
            Lc.el.style.zIndex = 1;
            Lt.el.style.zIndex = 2;
            Lt.el.style.opacity = '0';
        } else {
            Book.turn.el.classList.add('live');
            Book.turn.el.style.zIndex = 3;
            Book.under.el.classList.add('under');
            Book.under.el.style.zIndex = 1;
        }
        Book.p = 0;
        pose(0);
        setDots(t);
        state.slide = t;
    }

    function finish(commit) {
        if (commit) SFX.play('thud', Book.qt ? 0.5 : 1);
        var cur = Book.cur,
            tgt = Book.tgt;
        var Lc = Book.leaves[cur],
            Lt = Book.leaves[tgt];
        var keep = commit ? tgt : cur,
            drop = commit ? cur : tgt;
        var Lk = Book.leaves[keep],
            Ld = Book.leaves[drop];
        resetLeaf(Ld);
        Ld.el.classList.remove('on', 'cur');
        Ld.el.setAttribute('tabindex', '-1');
        resetLeaf(Lk);
        Lk.el.classList.add('on', 'cur');
        Lk.el.setAttribute('tabindex', '0');
        if (Book.hadFocus) {
            try {
                Lk.el.focus({
                    preventScroll: true
                });
            } catch (_) {}
            Book.hadFocus = false;
        }
        Book.cur = keep;
        state.slide = keep;
        Book.turn = Book.under = null;
        Book.busy = false;
        Book.p = 0;
        setDots(keep);
        idle(function() {
            buildLeaf((keep + 1) % Book.n);
            buildLeaf((keep + Book.n - 1) % Book.n);
        });
        sync();
    }

    function tween(from, to, dur, ease, done) {
        cancelAnimationFrame(Book.raf);
        var t0 = 0;

        function step(now) {
            if (!t0) t0 = now;
            var k = dur <= 0 ? 1 : Math.min(1, (now - t0) / dur);
            Book.p = from + (to - from) * ease(k);
            pose(Book.p);
            if (k < 1) Book.raf = requestAnimationFrame(step);
            else {
                Book.raf = 0;
                done();
            }
        }
        Book.raf = requestAnimationFrame(step);
    }

    function easeIO(t) {
        return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }

    function easeOut(t) {
        return 1 - Math.pow(1 - t, 3);
    }

    function turnTo(t, dir) {
        if (Book.busy || !Book.n || t === Book.cur) return false;
        clearTimeout(Book.timer);
        prepare(t, dir);
        tween(0, 1, Book.fade ? 420 : 980, Book.fade ? easeOut : easeIO, function() {
            finish(true);
        });
        return true;
    }

    // keeps the old name used elsewhere
    function go(i) {
        if (i === Book.cur) return;
        turnTo(i, i > Book.cur ? 1 : -1);
    }

    function canAuto() {
        return Book.n > 1 && !Book.busy && !Book.drag && !Book.hover && Book.visible && !document.hidden && V.mode !== 'detail' && V.ready;
    }

    function sync() {
        clearTimeout(Book.timer);
        if (!canAuto()) return;
        Book.timer = setTimeout(function() {
            if (canAuto()) {
                Book.quiet = true;
                if (!turnTo((Book.cur + 1) % Book.n, 1)) Book.quiet = false;
            }
        }, AUTO_MS);
    }

    // opening flourish: the first page swings open once
    Book.intro = function() {
        if (Book.introDone) return;
        Book.introDone = true;
        V.ready = true;
        var L = Book.leaves[0];
        if (!L || RM() || lite || Book.busy) {
            sync();
            return;
        }
        Book.busy = true;
        SFX.play('page', 1.1);
        L.el.classList.add('live');
        var t0 = 0;

        function step(now) {
            if (!t0) t0 = now;
            var k = Math.min(1, (now - t0) / 1200),
                e = easeOut(k);
            var q = 0.34 * (1 - e);
            poseTurning(L, q);
            if (k < 1) requestAnimationFrame(step);
            else {
                resetLeaf(L);
                Book.busy = false;
                sync();
            }
        }
        requestAnimationFrame(step);
    };

    function bindBook() {
        var el = Book.el;
        // clicks (suppressed right after a drag)
        Book.stage.addEventListener('click', function(e) {
            var s = e.target.closest('.slide');
            if (!s || !s.classList.contains('cur')) return;
            if (Date.now() < Book.noClick || Book.busy) return;
            gotoApp(s.getAttribute('data-id'), $('.big', s));
        });
        Book.stage.addEventListener('keydown', function(e) {
            var s = e.target.closest('.slide');
            if (s && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                gotoApp(s.getAttribute('data-id'), $('.big', s));
            }
        });
        el.addEventListener('keydown', function(e) {
            if (e.key === 'ArrowRight') turnTo((Book.cur + 1) % Book.n, 1);
            else if (e.key === 'ArrowLeft') turnTo((Book.cur + Book.n - 1) % Book.n, -1);
        });
        // indicators are real controls
        $('.dots').addEventListener('click', function(e) {
            var d = e.target.closest('i');
            if (!d) return;
            var i = +d.getAttribute('data-i');
            go(i);
        });

        // pointer: hover pause + parallax (mouse), drag-to-turn (touch + mouse)
        var mx = 0,
            my = 0,
            pr = 0;
        el.addEventListener('pointerenter', function(e) {
            if (e.pointerType === 'mouse') {
                Book.hover = true;
                clearTimeout(Book.timer);
            }
        });
        el.addEventListener('pointerleave', function(e) {
            if (e.pointerType === 'mouse') {
                Book.hover = false;
                el.style.setProperty('--mx', 0);
                el.style.setProperty('--my', 0);
                sync();
            }
        });
        el.addEventListener('focusin', function() {
            Book.hover = true;
            clearTimeout(Book.timer);
        });
        el.addEventListener('focusout', function() {
            Book.hover = false;
            sync();
        });
        el.addEventListener('pointermove', function(e) {
            if (e.pointerType !== 'mouse' || lite || RM() || Book.drag) return;
            var r = el.getBoundingClientRect();
            mx = (e.clientX - r.left) / r.width - 0.5;
            my = (e.clientY - r.top) / r.height - 0.5;
            if (!pr) pr = requestAnimationFrame(function() {
                pr = 0;
                el.style.setProperty('--mx', (mx * 2).toFixed(3));
                el.style.setProperty('--my', (my * 2).toFixed(3));
            });
        });

        var D = null;
        el.addEventListener('pointerdown', function(e) {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            if (Book.busy || D) return;
            if (e.target.closest('.dots')) return;
            D = {
                id: e.pointerId,
                x: e.clientX,
                y: e.clientY,
                t: performance.now(),
                dir: 0,
                dx: 0,
                type: e.pointerType
            };
        });
        el.addEventListener('pointermove', function(e) {
            if (!D || e.pointerId !== D.id) return;
            var dx = e.clientX - D.x,
                dy = e.clientY - D.y;
            D.dx = dx;
            if (!D.dir) {
                if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                    D.dir = dx < 0 ? 1 : -1;
                    Book.drag = true;
                    clearTimeout(Book.timer);
                    var t = D.dir > 0 ? (Book.cur + 1) % Book.n : (Book.cur + Book.n - 1) % Book.n;
                    if (Book.n < 2) {
                        D = null;
                        Book.drag = false;
                        return;
                    }
                    prepare(t, D.dir);
                    try {
                        el.setPointerCapture(e.pointerId);
                    } catch (_) {}
                } else if (Math.abs(dy) > 12) {
                    D = null;
                }
                return;
            }
            var along = dx * -D.dir; // positive when moving in the turning direction
            var p = along > 0 ? clamp(along / (Book.lw * 0.7), 0, 1) : 0;
            Book.p = p;
            pose(p);
        });

        function release(e, cancelled) {
            if (!D || (e && e.pointerId !== D.id)) return;
            var d = D;
            D = null;
            if (!d.dir) return;
            Book.drag = false;
            Book.noClick = Date.now() + 350;
            var along = d.dx * -d.dir;
            var v = Math.abs(d.dx) / Math.max(1, performance.now() - d.t);
            var commit = !cancelled && ((along > 40) || (along > 14 && v > 0.45));
            var from = Book.p;
            if (commit) tween(from, 1, Book.fade ? 300 : Math.max(260, 760 * (1 - from)), easeOut, function() {
                finish(true);
            });
            else tween(from, 0, Book.fade ? 200 : Math.max(220, 420 * from), easeOut, function() {
                finish(false);
            });
        }
        el.addEventListener('pointerup', function(e) {
            release(e, false);
        });
        el.addEventListener('pointercancel', function(e) {
            release(e, true);
        });

        if (window.ResizeObserver) {
            new ResizeObserver(function() {
                measure();
            }).observe(el);
        } else window.addEventListener('resize', measure);

        if ('IntersectionObserver' in window) {
            new IntersectionObserver(function(en) {
                Book.visible = en[0].isIntersecting;
                sync();
            }, {
                threshold: 0.25
            }).observe(el);
        } else Book.visible = true;
        document.addEventListener('visibilitychange', sync);
    }

    /* =========================================================
       LIST (cards built once, filtered in place — no re-render churn)
       ========================================================= */
    var cardsBuilt = false;

    function buildCards() {
        $('#secTitle').innerHTML = '<span class="emo">🔥</span> <span class="tw">Top Free Apps</span>';
        $('#list').innerHTML = APPS.map(function(a) {
            var action = a.url ? '<span class="get">OPEN</span><small>Web App</small>' : '<span class="get soon">UPCOMING</span><small>Coming soon</small>';
            var meta = esc(a.cat) + ' <span>·</span> ' + esc(a.installs) + ' <span>·</span> <span class="st">★</span> ' + a.rating;
            return '<div class="card" data-id="' + a.id + '" data-tilt="card" tabindex="0" role="link" style="--c:' + a.color + '">' +
                '<span class="shine" aria-hidden="true"></span>' +
                '<div class="ico-wrap">' + iconHTML(a) + '</div>' +
                '<div class="info"><h3>' + esc(a.name) + '</h3><div class="dev">𝑼𝑽𝒔𝒕𝒖𝒅𝒚𝑿 <i class="ri-verified-badge-fill"></i></div><div class="meta">' + meta + '</div></div>' +
                '<div class="act">' + action + '</div></div>';
        }).join('');
        var list = $('#list');
        // one delegated listener replaces per-card handlers
        list.addEventListener('click', function(e) {
            var c = e.target.closest('.card');
            if (c) gotoApp(c.getAttribute('data-id'), $('.app-ico', c));
        });
        list.addEventListener('keydown', function(e) {
            var c = e.target.closest('.card');
            if (c && e.key === 'Enter') gotoApp(c.getAttribute('data-id'), $('.app-ico', c));
        });
        $$('.card').forEach(watch);
        watch($('.sec-head'));
        watch($('.top'));
        watch($('.mobile-search'));
        cardsBuilt = true;
    }

    function renderList() {
        var first = !cardsBuilt;
        if (first) buildCards();
        applyFilter(!first);
    }

    function applyFilter(animate) {
        var q = state.q.trim().toLowerCase();
        var cards = $$('.card');
        var before = {};
        if (animate && !RM()) cards.forEach(function(c) {
            if (!c.hidden) before[c.getAttribute('data-id')] = c.getBoundingClientRect().top;
        });
        var shown = 0,
            fresh = [];
        cards.forEach(function(c) {
            var a = byId(c.getAttribute('data-id'));
            var m = !q || a.name.toLowerCase().indexOf(q) > -1 || a.cat.toLowerCase().indexOf(q) > -1;
            var was = !c.hidden;
            c.hidden = !m;
            if (m) {
                shown++;
                if (!was && animate) fresh.push(c);
            }
        });
        // newly visible cards fade/rise in again; the ones that stay glide to their new spot (FLIP)
        fresh.forEach(function(c) {
            c.classList.remove('in');
            if (io) io.observe(c);
            else c.classList.add('in');
        });
        if (animate && !RM()) cards.forEach(function(c) {
            var id = c.getAttribute('data-id');
            if (c.hidden || before[id] === undefined || !c.animate) return;
            var dy = before[id] - c.getBoundingClientRect().top;
            if (Math.abs(dy) > 1) c.animate([{
                translate: '0 ' + dy + 'px'
            }, {
                translate: '0 0'
            }], {
                duration: 480,
                easing: 'cubic-bezier(.16,1,.3,1)'
            });
        });
        var cnt = $('#secCount'),
            txt = shown + ' apps';
        if (cnt.textContent !== txt) {
            cnt.textContent = txt;
            cnt.classList.remove('tick');
            void cnt.offsetWidth;
            cnt.classList.add('tick');
        }
        var empty = !shown;
        $('#empty').hidden = !empty;
        $('#emptyMsg').textContent = 'Try a different search.';
        $('#clearBtn').style.display = '';
    }

    /* =========================================================
       DETAIL
       ========================================================= */
    function openApp(a) {
        if (!a.url) {
            toast('Coming soon');
            return;
        }
        toast('Opening ' + a.name + '...');
        window.open(a.url, '_blank', 'noopener');
    }

    function renderDetail(a) {
        var cta = a.url ?
            '<button class="cta alt rip-host" id="visitBtn"><i class="ri-global-line"></i> Visit Website</button>' :
            '<div class="cta alt upcoming-label" aria-label="Coming soon"><i class="ri-time-line"></i> Upcoming</div>';
        var keyTutorialButton =
            '<button class="key-tutorial-btn rip-host" id="keyTutorialBtn" type="button"><i class="ri-youtube-fill"></i> HOW TO GENERATE KEY 🗝️</button>';
        var keyTutorialVideo =
            '<section class="key-tutorial" id="keyTutorial" aria-label="How to generate key video">' +
            '<div class="key-video-frame" id="keyVideoFrame"></div>' +
            '<a class="watch-youtube-btn" href="https://youtube.com/shorts/BzA35WfDrow?si=EPH1qDJ-fu06i2qj" target="_blank" rel="noopener noreferrer">' +
            '<i class="ri-youtube-fill"></i> Watch on YouTube</a></section>';
        var cut = clamp((5 - parseFloat(a.rating)) / 5 * 100, 0, 100).toFixed(1) + '%';
        $('#view-detail').innerHTML =
            '<div class="dhead"><button id="backBtn" class="rip-host"><i class="ri-arrow-left-s-line"></i> Apps</button>' +
            '<div class="r"><button id="shareBtn" class="rip-host" aria-label="Share"><i class="ri-share-forward-line"></i></button></div></div>' +
            '<div class="hero" style="--c:' + a.color + '">' + iconHTML(a).replace('<img class="app-ico ', '<img data-tilt="icon" class="app-ico ').replace('loading="lazy" ', '') + '<div><h2>' + esc(a.name) + '</h2><div class="dev" style="font-size:15px;margin-top:6px">𝑼𝑽𝒔𝒕𝒖𝒅𝒚𝑿 <i class="ri-verified-badge-fill"></i></div>' +
            '<div class="chips"><span class="chip">' + esc(a.cat) + '</span><span class="chip">Web App</span>' + '<span class="chip hi">★ ' + a.rating + '</span>' + '</div></div></div>' +
            cta +
            keyTutorialButton +
            '<div class="stats"><div class="stat" style="--n:0"><small>Rating</small><b data-count>' + a.rating + '</b><span class="stars" style="--cut:' + cut + '">★★★★★</span></div><div class="stat" style="--n:1"><small>Users</small><b data-count>' + esc(a.installs) + '</b><span>Students</span></div><div class="stat" style="--n:2"><small>Price</small><b>Free</b><span>Always</span></div></div>' +
            keyTutorialVideo +
            '<div class="dsec"><h3>About This App</h3><div class="about">' + esc(aboutText(a)) + '</div></div>';
        $('#backBtn').onclick = function() {
            if (V.fromHome && history.length > 1) history.back();
            else location.hash = '#/';
        };
        $('#shareBtn').onclick = function() {
            var url = a.url || (location.origin + location.pathname + '#/app/' + a.id),
                data = {
                    title: a.name,
                    text: 'Check out ' + a.name + ' on 𝑼𝑽𝒔𝒕𝒖𝒅𝒚𝑿!',
                    url: url
                };
            if (navigator.share) navigator.share(data).catch(function() {});
            else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function() {
                toast('Link copied');
            });
        };
        var keyTutorialBtn = $('#keyTutorialBtn');
        if (keyTutorialBtn) {
            keyTutorialBtn.onclick = function() {
                var video = $('#keyTutorial');
                var frame = $('#keyVideoFrame');
                if (video && frame) {
                    if (!frame.querySelector('iframe')) {
                        frame.innerHTML =
                            '<iframe src="https://www.youtube-nocookie.com/embed/BzA35WfDrow?playsinline=1&rel=0" ' +
                            'title="How to Generate Key - UVstudyX tutorial" ' +
                            'referrerpolicy="strict-origin-when-cross-origin" ' +
                            'allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" ' +
                            'allowfullscreen></iframe>';
                    }
                    video.classList.add('is-visible');
                    video.scrollIntoView({ behavior: RM() ? 'auto' : 'smooth', block: 'center' });
                }
            };
        }
        if (a.url && $('#visitBtn')) {
            $('#visitBtn').onclick = function() {
                openApp(a);
            };
        }
    }

    function countUp(host) {
        if (RM()) return;
        SFX.count();
        $$('[data-count]', host).forEach(function(b) {
            var txt = b.textContent,
                m = txt.match(/^(\d+(?:\.\d+)?)(.*)$/);
            if (!m) return;
            var end = parseFloat(m[1]),
                dec = (m[1].split('.')[1] || '').length,
                suf = m[2],
                t0 = 0;
            b.textContent = (0).toFixed(dec) + suf;

            function step(now) {
                if (!t0) t0 = now + 450; // wait for the card to appear
                var k = clamp((now - t0) / 1000, 0, 1);
                b.textContent = (end * easeOut(k)).toFixed(dec) + suf;
                if (k < 1) requestAnimationFrame(step);
                else b.textContent = txt;
            }
            requestAnimationFrame(step);
        });
    }

    /* ---------- shared-element flight ---------- */
    function rect(el) {
        var r = el.getBoundingClientRect();
        return {
            left: r.left,
            top: r.top,
            width: r.width,
            height: r.height
        };
    }

    function px(v) {
        var n = parseFloat(v);
        return isNaN(n) ? 0 : n;
    }

    function endFlight() {
        var f = V.flight;
        if (!f) return;
        V.flight = null;
        clearTimeout(f.safety);
        try {
            f.anim.cancel();
        } catch (_) {}
        if (f.clone.parentNode) f.clone.parentNode.removeChild(f.clone);
        if (f.target) f.target.style.visibility = '';
    }

    // fly a clone from rect `from` to the on-screen position of `target`
    function fly(srcNode, from, target, onLand) {
        endFlight();
        if (!srcNode || !target || RM() || !target.animate) {
            if (onLand) onLand();
            return;
        }
        SFX.play(onLand ? 'fly' : 'flyBack');
        var to = rect(target);
        var vh = window.innerHeight,
            vw = window.innerWidth;
        var ok = from && from.width > 4 && to.width > 4 && to.top > -to.height && to.top < vh && to.left > -to.width && to.left < vw;
        var c = srcNode.cloneNode(true);
        c.removeAttribute('loading');
        c.removeAttribute('data-tilt');
        c.className = 'app-ico fly' + (srcNode.classList.contains('ph') ? ' ph' : '');
        c.style.width = to.width + 'px';
        c.style.height = to.height + 'px';
        c.style.background = srcNode.classList.contains('ph') ? '' : '#fff';
        var r1 = px(getComputedStyle(target).borderRadius) || 20;
        var r0 = px(getComputedStyle(srcNode).borderRadius) || 18;
        document.body.appendChild(c);
        var f = {
            clone: c,
            target: target,
            anim: null
        };
        V.flight = f;
        target.style.visibility = 'hidden';
        var land = function() {
            clearTimeout(f.safety);
            if (V.flight !== f) return;
            V.flight = null;
            SFX.play('land');
            if (c.parentNode) c.parentNode.removeChild(c);
            target.style.visibility = '';
            if (onLand) onLand();
        };
        f.safety = setTimeout(function() {
            if (V.flight === f) endFlight();
            if (onLand) onLand();
        }, 1500);
        if (!ok) { // fall back to a soft fade-in at the destination
            f.anim = c.animate([{
                transform: 'translate(' + to.left + 'px,' + to.top + 'px) scale(.9)',
                opacity: 0
            }, {
                transform: 'translate(' + to.left + 'px,' + to.top + 'px) scale(1)',
                opacity: 1
            }], {
                duration: 380,
                easing: 'cubic-bezier(.16,1,.3,1)',
                fill: 'forwards'
            });
            f.anim.onfinish = land;
            return;
        }
        var sx = from.width / to.width,
            sy = from.height / to.height;
        var mx = (from.left + to.left) / 2,
            my = (from.top + to.top) / 2 - Math.min(40, Math.abs(to.top - from.top) * 0.12);
        var ms = (sx + 1) / 2 * 1.1;
        f.anim = c.animate([{
            transform: 'translate(' + from.left + 'px,' + from.top + 'px) scale(' + sx + ',' + sy + ')',
            borderRadius: (r0 / sx) + 'px',
            boxShadow: '0 6px 16px rgba(0,0,0,.3)'
        }, {
            offset: 0.5,
            transform: 'translate(' + mx + 'px,' + my + 'px) scale(' + ms + ')',
            borderRadius: ((r0 / sx + r1) / 2) + 'px',
            boxShadow: '0 30px 60px rgba(56,189,248,.35), 0 0 40px rgba(99,102,241,.45)'
        }, {
            transform: 'translate(' + to.left + 'px,' + to.top + 'px) scale(1)',
            borderRadius: r1 + 'px',
            boxShadow: '0 6px 16px rgba(0,0,0,.2)'
        }], {
            duration: 640,
            easing: 'cubic-bezier(.22,.9,.24,1)',
            fill: 'forwards'
        });
        f.anim.onfinish = land;
        f.anim.oncancel = function() {};
    }

    function enterDetail(a, from, src) {
        var dv = $('#view-detail'),
            ico = $('.hero .app-ico', dv);
        if (!RM()) {
            dv.classList.remove('enter');
            void dv.offsetWidth;
            dv.classList.add('enter');
            SFX.later('sparkle', 900);
            countUp(dv);
        }
        if (ico && src && from) {
            fly(src, from, ico, function() {
                ico.classList.add('landed');
            });
        } else if (!RM()) SFX.play('swipe');
    }

    /* ---------- routing ---------- */
    function route() {
        var m = location.hash.match(/^#\/app\/([\w-]+)/),
            a = m && byId(m[1]);
        var prev = V.mode;
        endFlight();
        if (a) {
            if (prev === 'home') {
                V.homeY = window.pageYOffset || 0;
                V.fromHome = true;
            }
            var src = V.src && V.src.isConnected ? V.src : null;
            var from = src ? rect(src) : null; // measure before the home view is hidden
            if (src && from.width < 4) from = null;
            V.src = null;
            var srcClone = src;
            $('#view-home').hidden = true;
            $('#view-detail').hidden = false;
            renderDetail(a);
            window.scrollTo(0, 0);
            V.mode = 'detail';
            clearTimeout(Book.timer);
            if (V.ready || prev) {
                enterDetail(a, from, srcClone);
            } else {
                V.deferEnter = a;
            }
        } else {
            var hero = prev === 'detail' ? $('#view-detail .hero .app-ico') : null;
            var heroRect = hero ? rect(hero) : null;
            var heroNode = hero ? hero.cloneNode(true) : null;
            var id = state.lastId;
            $('#view-detail').hidden = true;
            $('#view-home').hidden = false;
            V.mode = 'home';
            renderList();
            if (prev === 'detail') {
                window.scrollTo(0, V.homeY);
                var hv = $('#view-home');
                hv.classList.remove('view-in');
                void hv.offsetWidth;
                if (!RM()) hv.classList.add('view-in');
                var card = id && $('.card[data-id="' + id + '"] .app-ico');
                if (heroNode && heroRect && card && !card.closest('.card').hidden) {
                    fly(heroNode, heroRect, card, null);
                }
            }
            measure();
            sync();
        }
        if (a) state.lastId = a.id;
    }
    window.addEventListener('hashchange', route);

    /* ---------- search ---------- */
    $$('.q').forEach(function(inp) {
        inp.addEventListener('input', function() {
            state.q = inp.value;
            $$('.q').forEach(function(o) {
                if (o !== inp) o.value = inp.value;
            });
            renderSideApps();
            if (location.hash !== '#/' && location.hash !== '') location.hash = '#/';
            else renderList();
        });
    });
    $('#clearBtn').onclick = function() {
        state.q = '';
        state.tab = 'all';
        $$('.q').forEach(function(i) {
            i.value = '';
        });
        renderTabs();
        renderList();
    };

    /* =========================================================
       3D TILT (desktop pointer) + press feedback (touch)
       delegated: no per-element listeners to leak
       ========================================================= */
    var Tilt = {
        el: null,
        r: null,
        y0: 0,
        raf: 0,
        px: 0,
        py: 0
    };

    function tiltMax(el) {
        return el.getAttribute('data-tilt') === 'icon' ? [14, 14] : [7, 4.5];
    }

    function tiltApply() {
        Tilt.raf = 0;
        var el = Tilt.el;
        if (!el || !Tilt.r) return;
        var r = Tilt.r,
            sy = (window.pageYOffset || 0) - Tilt.y0;
        var x = clamp((Tilt.px - r.left) / r.width, 0, 1),
            y = clamp((Tilt.py - (r.top - sy)) / r.height, 0, 1);
        var m = tiltMax(el);
        el.style.setProperty('--ry', ((x - 0.5) * 2 * m[1]).toFixed(2) + 'deg');
        el.style.setProperty('--rx', (-(y - 0.5) * 2 * m[0]).toFixed(2) + 'deg');
        el.style.setProperty('--gx', (x * r.width).toFixed(0) + 'px');
        el.style.setProperty('--gy', (y * r.height).toFixed(0) + 'px');
    }

    function tiltLeave() {
        var el = Tilt.el;
        if (!el) return;
        Tilt.el = null;
        Tilt.r = null;
        el.classList.remove('tilting');
        ['--rx', '--ry', '--gx', '--gy'].forEach(function(p) {
            el.style.removeProperty(p);
        });
    }
    document.addEventListener('pointermove', function(e) {
        if (e.pointerType !== 'mouse' || lite || RM() || !FINEQ.matches) return;
        var t = e.target.closest ? e.target.closest('[data-tilt]') : null;
        if (t !== Tilt.el) {
            tiltLeave();
            if (!t) return;
            Tilt.el = t;
            Tilt.r = t.getBoundingClientRect();
            Tilt.y0 = window.pageYOffset || 0;
            t.classList.add('tilting');
        }
        Tilt.px = e.clientX;
        Tilt.py = e.clientY;
        if (!Tilt.raf) Tilt.raf = requestAnimationFrame(tiltApply);
    }, {
        passive: true
    });
    document.addEventListener('pointerout', function(e) {
        if (!e.relatedTarget) tiltLeave();
    }, {
        passive: true
    });
    window.addEventListener('blur', tiltLeave);

    // touch / pen: soft 3D press toward the finger, released on lift or scroll
    var press = {
        el: null,
        t: 0
    };

    function pressEnd() {
        var el = press.el;
        if (!el) return;
        press.el = null;
        var wait = Math.max(0, 130 - (performance.now() - press.t));
        setTimeout(function() {
            el.classList.remove('pressed');
            ['--rx', '--ry', '--gx', '--gy'].forEach(function(p) {
                el.style.removeProperty(p);
            });
        }, wait);
    }
    document.addEventListener('pointerdown', function(e) {
        if (e.pointerType === 'mouse') return;
        var c = e.target.closest ? e.target.closest('.card') : null;
        if (!c) return;
        var r = c.getBoundingClientRect(),
            x = clamp((e.clientX - r.left) / r.width, 0, 1),
            y = clamp((e.clientY - r.top) / r.height, 0, 1);
        press.el = c;
        press.t = performance.now();
        if (!lite && !RM()) {
            c.style.setProperty('--ry', ((x - 0.5) * 6).toFixed(2) + 'deg');
            c.style.setProperty('--rx', (-(y - 0.5) * 6).toFixed(2) + 'deg');
        }
        c.style.setProperty('--gx', (x * r.width).toFixed(0) + 'px');
        c.style.setProperty('--gy', (y * r.height).toFixed(0) + 'px');
        c.classList.add('pressed');
    }, {
        passive: true
    });
    ['pointerup', 'pointercancel'].forEach(function(n) {
        document.addEventListener(n, pressEnd, {
            passive: true
        });
    });

    /* ---------- ripple feedback ---------- */
    document.addEventListener('pointerdown', function(e) {
        if (RM() || !e.target.closest) return;
        var host = e.target.closest('.rip-host, .card .shine, .card');
        if (!host) return;
        if (host.classList.contains('card')) host = $('.shine', host);
        if (!host) return;
        var r = host.getBoundingClientRect(),
            d = Math.max(r.width, r.height) * 2.1;
        var s = document.createElement('span');
        s.className = 'rip';
        s.style.cssText = 'width:' + d + 'px;height:' + d + 'px;left:' + (e.clientX - r.left - d / 2) + 'px;top:' + (e.clientY - r.top - d / 2) + 'px';
        host.appendChild(s);
        setTimeout(function() {
            if (s.parentNode) s.parentNode.removeChild(s);
        }, 750);
    }, {
        passive: true
    });

    /* =========================================================
       SCROLL DEPTH (one rAF-throttled passive listener)
       ========================================================= */
    (function scrollFx() {
        var atmos = $('#atmos'),
            tick = false,
            lastY = -1;

        function frame() {
            tick = false;
            var y = window.pageYOffset || 0;
            if (Math.abs(y - lastY) < 0.5) return;
            lastY = y;
            atmos.style.setProperty('--sy', y.toFixed(0));
            if (Book.visible && !lite && !RM() && Book.el) {
                Book.el.style.setProperty('--sp', clamp(y / (Book.el.offsetHeight + 80), 0, 1).toFixed(3));
            }
        }
        window.addEventListener('scroll', function() {
            if (!tick) {
                tick = true;
                requestAnimationFrame(frame);
            }
        }, {
            passive: true
        });
    })();

    /* ---------- ambient dust (tiny, CSS-animated) ---------- */
    (function dust() {
        var host = $('#atmos .dust');
        if (!host || lite || RM()) return;
        var n = FINEQ.matches ? 22 : 9,
            h = '';
        for (var i = 0; i < n; i++) {
            var z = (1.5 + Math.random() * 2.2).toFixed(1);
            h += '<i style="--x:' + (Math.random() * 100).toFixed(1) + '%;--z:' + z + 'px;--t:' + (14 + Math.random() * 16).toFixed(1) + 's;--dl:-' + (Math.random() * 24).toFixed(1) + 's;--dx:' + ((Math.random() - .5) * 120).toFixed(0) + 'px"></i>';
        }
        host.innerHTML = h;
    })();

    /* =========================================================
       JOIN-CHANNEL POPUP (shows after the opening on every load)
       ========================================================= */
    var Pop = (function joinPopup() {
        var el = $('#joinPop');
        if (!el) return {
            open: function() {}
        };
        var closing = 0,
            lastFocus = null;

        function close() {
            if (el.hidden || el.classList.contains('closing')) return;
            el.classList.remove('open');
            el.classList.add('closing');
            document.body.style.overflow = '';
            clearTimeout(closing);
            closing = setTimeout(function() {
                el.hidden = true;
                el.classList.remove('closing');
                if (lastFocus && lastFocus.focus) try {
                    lastFocus.focus({
                        preventScroll: true
                    });
                } catch (_) {}
            }, RM() ? 0 : 380);
        }

        function open() {
            if (!el.hidden) return;
            lastFocus = document.activeElement;
            el.hidden = false;
            document.body.style.overflow = 'hidden';
            void el.offsetWidth;
            el.classList.add('open');
            setTimeout(function() {
                try {
                    $('#jpClose').focus({
                        preventScroll: true
                    });
                } catch (_) {}
            }, 60);
        }
        $('#jpClose').onclick = close;
        el.addEventListener('click', function(e) {
            if (e.target === el) close();
        });
        $$('.jp-btn', el).forEach(function(b) {
            b.addEventListener('click', close);
        });
        document.addEventListener('keydown', function(e) {
            if (el.hidden) return;
            if (e.key === 'Escape') close();
            else if (e.key === 'Tab') { // keep focus inside the dialog
                var f = $$('a[href],button', el).filter(function(x) {
                    return !x.disabled;
                });
                if (!f.length) return;
                var first = f[0],
                    last = f[f.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                }
            }
        });
        return {
            open: open
        };
    })();

    /* ---------- no zoom on tap / pinch, no image save on press ---------- */
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function(n) {
        document.addEventListener(n, function(e) {
            e.preventDefault();
        });
    });
    document.addEventListener('dblclick', function(e) {
        e.preventDefault();
    }, {
        passive: false
    });
    // (pinch-zoom is blocked by touch-action in CSS, so no scroll-blocking touchmove listener is needed)
    document.addEventListener('contextmenu', function(e) {
        if (e.target && e.target.tagName === 'IMG') e.preventDefault();
    });
    document.addEventListener('dragstart', function(e) {
        if (e.target && e.target.tagName === 'IMG') e.preventDefault();
    });

    /* =========================================================
       CINEMATIC OPENING
       Real readiness drives the ring; never longer than MAX; tap to skip.
       ========================================================= */
    function bootSplash() {
        var el = $('#splash');
        var done = false,
            waiting = false,
            wt = 0,
            startedAt = 0,
            t0 = performance.now();
        var MIN = RM() ? 450 : 1500,
            MAX = 3400;
        var prg = el && $('.prg', el);
        var C = 377,
            p = 0,
            lastT = t0;
        var sig = {
            fonts: false,
            load: document.readyState === 'complete',
            img: false
        };
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(function() {
            sig.fonts = true;
        });
        else sig.fonts = true;
        if (!sig.load) window.addEventListener('load', function() {
            sig.load = true;
        });
        var first = Book.items[0] && byId(Book.items[0].id);
        if (first && first.icon) {
            var im = new Image();
            im.onload = im.onerror = function() {
                sig.img = true;
            };
            im.src = first.icon;
        } else sig.img = true;

        function finishSplash() {
            if (done) return;
            done = true;
            SFX.introStop();
            SFX.play('out');
            V.ready = true;
            document.body.classList.add('ready');
            if (el) {
                el.classList.add('out');
                setTimeout(function() {
                    el.hidden = true;
                }, 900);
            }
            setTimeout(startReveals, RM() ? 0 : 280);
            if (V.deferEnter) {
                var a = V.deferEnter;
                V.deferEnter = null;
                enterDetail(a, null, null);
            }
            setTimeout(Pop.open, RM() ? 300 : 1100);
            if (V.mode === 'detail') Book.introDone = true;
        }
        if (!el) {
            finishSplash();
            return;
        }
        el.addEventListener('click', function() {
            if (waiting) { // first tap: unlock audio, then the opening plays with its sounds
                SFX.unlock().then(begin);
                return;
            }
            if (performance.now() - startedAt < 500) return; // the tap that started the opening must not skip it
            if (SFX.consumeTap()) return; // a first tap during the opening only unlocks audio; the opening keeps playing
            finishSplash();
        });
        document.addEventListener('keydown', function onk(e) {
            if (done) {
                document.removeEventListener('keydown', onk);
                return;
            }
            if (waiting) {
                if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') return;
                SFX.unlock().then(begin);
                return;
            }
            if (e.key === 'Escape' || e.key === 'Enter') finishSplash();
        });

        function frame(now) {
            if (done) return;
            var t = now - t0,
                all = sig.fonts && sig.load && sig.img;
            var target = Math.min(1, t / MIN);
            if (!all) target = Math.min(target, 0.9);
            var dt = Math.min(100, now - lastT);
            lastT = now;
            p += (target - p) * (1 - Math.exp(-dt / 70));
            if (prg) prg.style.strokeDashoffset = (C * (1 - p)).toFixed(1);
            if ((all && t >= MIN && p > 0.985) || t >= MAX) {
                if (prg) prg.style.strokeDashoffset = 0;
                setTimeout(finishSplash, 140);
                return;
            }
            requestAnimationFrame(frame);
        }

        // start the opening: animation + sounds begin together from here
        function begin() {
            if (!waiting) return;
            waiting = false;
            clearTimeout(wt);
            root.classList.remove('wait-on');
            el.classList.remove('wait');
            t0 = performance.now();
            lastT = t0;
            startedAt = t0;
            SFX.intro();
            requestAnimationFrame(frame);
        }
        if (SFX.locked() && !RM()) {
            // the browser keeps audio locked until a tap, so hold the opening on its first frame;
            // it then plays together with its sound effects
            waiting = true;
            root.classList.add('wait-on');
            el.classList.add('wait');
            SFX.onRunning(begin); // browsers that allow autoplay (e.g. installed app) start straight away
            wt = setTimeout(begin, 6000); // safety: never block the site forever
        } else {
            SFX.intro();
            requestAnimationFrame(frame);
        }
    }

    /* ---------- init ---------- */
    renderTabs();
    renderBanner();
    route();
    bootSplash();
})();
