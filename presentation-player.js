/**
 * Matrix Basement Finishing - Standalone Interactive Ingage Web Player
 * Recreates https://web.ingage.io/p/VRUxOYX (Michigan ONLY_ Basement Presentation)
 */
(function () {
  'use strict';

  const PRES = window.INGAGE_PRESENTATION;
  if (!PRES) {
    console.error('Missing window.INGAGE_PRESENTATION data bundle.');
    return;
  }

  const STAGE_W = 1024;
  const STAGE_H = 768;

  // Build Theme Lookup Maps
  const THEME = (PRES.template && PRES.template.theme) || {};
  const NAMED_COLORS = {};
  (THEME.themeColors || []).forEach((tc) => {
    NAMED_COLORS[tc.identifier] = normalizeHex(tc.color);
  });

  const TEXT_STYLES = {};
  (THEME.textStyles || []).forEach((ts) => {
    TEXT_STYLES[ts.name] = ts.textFormat || {};
  });

  const FONT_WEIGHTS = {
    Light: 300,
    Regular: 400,
    regular: 400,
    Medium: 500,
    medium: 500,
    SemiBold: 600,
    semibold: 600,
    Bold: 700,
    bold: 700,
    ExtraBold: 800,
    extrabold: 800,
    Black: 900,
  };

  // Flatten visible pages across visible sections for linear + random access
  const SECTIONS = PRES.sections || [];
  const FLAT_PAGES = []; // { sectionIndex, pageIndexInSection, globalIndex, sectionName, page }
  const PAGE_BY_ID = {};

  SECTIONS.forEach((sec, sIdx) => {
    (sec.pages || []).forEach((p, pIdx) => {
      const entry = {
        sectionIndex: sIdx,
        pageIndexInSection: pIdx,
        globalIndex: FLAT_PAGES.length,
        sectionName: sec.name,
        page: p,
      };
      FLAT_PAGES.push(entry);
      PAGE_BY_ID[p.id] = entry;
    });
  });

  // Player State
  let currentGlobalIndex = 0;
  const navigationHistory = []; // Stack of previous globalIndex jumps

  // DOM References
  const stageScaler = document.getElementById('stage-scaler');
  const stageEl = document.getElementById('stage');
  const popupLayerEl = document.getElementById('popup-layer');
  const sectionTabsEl = document.getElementById('section-tabs');
  const pageCounterEl = document.getElementById('page-counter');
  const subpageDotsEl = document.getElementById('subpage-dots');
  const prevBtn = document.getElementById('prev-page-btn');
  const nextBtn = document.getElementById('next-page-btn');
  const backHistoryBtn = document.getElementById('back-history-btn');
  const tocBtn = document.getElementById('toc-btn');
  const tocOverlay = document.getElementById('toc-overlay');
  const tocCloseBtn = document.getElementById('toc-close-btn');
  const tocContent = document.getElementById('toc-content');
  const modalOverlay = document.getElementById('modal-overlay');
  const fullscreenBtn = document.getElementById('fullscreen-btn');
  const viewportEl = document.getElementById('viewport');

  // ================= HELPERS =================

  function normalizeHex(c) {
    if (!c || typeof c !== 'string') return '#000000';
    if (NAMED_COLORS[c]) return NAMED_COLORS[c];
    const trimmed = c.trim();
    if (trimmed.startsWith('#')) return trimmed;
    if (/^[0-9a-fA-F]{6,8}$/.test(trimmed)) return '#' + trimmed;
    return trimmed;
  }

  function resolveAssetUrl(path) {
    if (!path || typeof path !== 'string') return '';
    const base = path.split('/').pop();
    if (PRES.localAssets) {
      if (PRES.localAssets[path]) return PRES.localAssets[path];
      if (PRES.localAssets[base]) return PRES.localAssets[base];
    }
    if (PRES.remoteAssets) {
      if (PRES.remoteAssets[path]) return PRES.remoteAssets[path];
      if (PRES.remoteAssets[base]) return PRES.remoteAssets[base];
    }
    return path;
  }

  function getRemoteFallbackUrl(path) {
    if (!path || typeof path !== 'string' || !PRES.remoteAssets) return '';
    const base = path.split('/').pop();
    return PRES.remoteAssets[path] || PRES.remoteAssets[base] || '';
  }

  function applyBackgroundStyle(el, bgObj) {
    if (!bgObj || typeof bgObj !== 'object') return;
    const target = bgObj.contents || bgObj;
    const styleType = target.style || bgObj.style;

    if (styleType === 'solid' && target.color) {
      el.style.backgroundColor = normalizeHex(target.color);
    } else if (styleType === 'named' && target.identifier) {
      el.style.backgroundColor = normalizeHex(target.identifier);
    } else if (styleType === 'gradient' && Array.isArray(target.colors) && target.colors.length >= 2) {
      const c1 = normalizeHex(target.colors[0]);
      const c2 = normalizeHex(target.colors[1]);
      el.style.background = `linear-gradient(to bottom, ${c1}, ${c2})`;
    } else if (styleType === 'blur') {
      const blurStyle = target.blurStyle || 'light';
      if (blurStyle === 'dark') {
        el.style.backgroundColor = 'rgba(28, 28, 32, 0.78)';
      } else if (blurStyle === 'medium') {
        el.style.backgroundColor = 'rgba(110, 110, 115, 0.65)';
      } else {
        el.style.backgroundColor = 'rgba(255, 255, 255, 0.78)';
      }
      el.style.backdropFilter = 'blur(14px)';
      el.style.webkitBackdropFilter = 'blur(14px)';
    }
  }

  function applyBorderAndShadow(el, item) {
    if (item.cornerRadius) {
      el.style.borderRadius = `${item.cornerRadius}px`;
    }
    if (item.mask && item.mask.style === 'circle') {
      el.style.borderRadius = '50%';
    }
    if (item.border && item.border.width) {
      const bColor = normalizeHex(item.border.color || 'FFFFFF');
      el.style.border = `${item.border.width}px solid ${bColor}`;
    }
    if (item.shadow) {
      const s = item.shadow;
      const ox = s.offsetX || 0;
      const oy = s.offsetY || 0;
      const blur = s.blur !== undefined ? s.blur : 12;
      const op = s.opacity !== undefined ? s.opacity : 0.3;
      el.style.boxShadow = `${ox}px ${oy}px ${blur}px rgba(0, 0, 0, ${op})`;
    }
  }

  function positionFreeformElement(el, layout, canvasW, canvasH) {
    if (!layout) return { boxW: canvasW, boxH: canvasH };
    const boxW = (layout.width || 0) * canvasW;
    const boxH = (layout.height || 0) * canvasH;
    const left = ((layout.centerX || 0) - (layout.width || 0) / 2) * canvasW;
    const top = ((layout.centerY || 0) - (layout.height || 0) / 2) * canvasH;

    el.style.width = `${boxW}px`;
    el.style.height = `${boxH}px`;
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;

    if (layout.rotation && Math.abs(layout.rotation) > 0.0001) {
      el.style.transform = `rotate(${layout.rotation}rad)`;
    }
    return { boxW, boxH };
  }

  // ================= SVG ICONS =================

  function createStandardIconSvg(identifier, colorHex) {
    const stroke = colorHex || '#F78F2A';
    if (identifier === 'play') {
      return `<svg viewBox="0 0 24 24" width="52%" height="52%" fill="${stroke}"><polygon points="7,4 20,12 7,20"></polygon></svg>`;
    }
    if (identifier === 'arrowUpRightBox' || identifier === 'navigation') {
      return `<svg viewBox="0 0 24 24" width="56%" height="56%" fill="none" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg>`;
    }
    if (identifier === 'sideStack') {
      return `<svg viewBox="0 0 24 24" width="56%" height="56%" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="13" height="14" rx="2"/><path d="M19 7v10"/><path d="M22 9v6"/></svg>`;
    }
    if (identifier === 'readme') {
      return `<svg viewBox="0 0 24 24" width="56%" height="56%" fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`;
    }
    // Default: plus / plusSign
    return `<svg viewBox="0 0 24 24" width="56%" height="56%" fill="none" stroke="${stroke}" stroke-width="2.8" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
  }

  // ================= COMPONENT RENDERERS =================

  function renderFreeformPage(page, canvasW = STAGE_W, canvasH = STAGE_H) {
    const pageEl = document.createElement('div');
    pageEl.className = 'ingage-page';
    applyBackgroundStyle(pageEl, page.background);

    const items = (page.freeformOverlay && page.freeformOverlay.items) || [];
    items.forEach((item, idx) => {
      const compEl = renderFreeformComponent(item, canvasW, canvasH);
      if (compEl) {
        compEl.style.zIndex = String(idx + 1);
        pageEl.appendChild(compEl);
      }
    });

    // Legacy Button Overlay items
    const btnItems = (page.buttonOverlay && page.buttonOverlay.items) || [];
    btnItems.forEach((btn, bIdx) => {
      const btnEl = renderButtonOverlayItem(btn, canvasW, canvasH);
      if (btnEl) {
        btnEl.style.zIndex = String(100 + bIdx);
        pageEl.appendChild(btnEl);
      }
    });

    return pageEl;
  }

  function renderFreeformComponent(item, canvasW, canvasH) {
    const wrapper = document.createElement('div');
    wrapper.className = 'freeform-item';
    const { boxW, boxH } = positionFreeformElement(wrapper, item.layout, canvasW, canvasH);

    if (item.alpha !== undefined && item.alpha < 1) {
      wrapper.style.opacity = String(item.alpha);
    }

    const type = item.type;

    if (type === 'background-component') {
      applyBackgroundStyle(wrapper, item.background);
      applyBorderAndShadow(wrapper, item);
    } else if (type === 'freeform-image-component') {
      applyBorderAndShadow(wrapper, item);
      const imgWrap = document.createElement('div');
      imgWrap.className = 'freeform-image-wrap';
      if (item.cornerRadius) imgWrap.style.borderRadius = `${item.cornerRadius}px`;
      if (item.mask && item.mask.style === 'circle') imgWrap.style.borderRadius = '50%';

      const img = document.createElement('img');
      img.alt = '';
      const scale = item.scale !== undefined ? item.scale : 1;
      const ox = item.offsetX || 0;
      const oy = item.offsetY || 0;

      img.onload = function () {
        const nw = img.naturalWidth || boxW;
        const nh = img.naturalHeight || boxH;
        const arImg = nw / nh;
        const arBox = boxW / (boxH || 1);

        if (arImg > arBox) {
          img.style.height = `${boxH * scale}px`;
          img.style.width = 'auto';
        } else {
          img.style.width = `${boxW * scale}px`;
          img.style.height = 'auto';
        }
        const tx = ox * boxW;
        const ty = oy * boxH;
        img.style.transform = `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px))`;
      };

      const fallback = getRemoteFallbackUrl(item.filename);
      img.onerror = function () {
        if (fallback && img.src !== fallback) img.src = fallback;
      };
      img.src = resolveAssetUrl(item.filename);

      imgWrap.appendChild(img);
      wrapper.appendChild(imgWrap);
    } else if (type === 'freeform-video-component') {
      applyBorderAndShadow(wrapper, item);
      const vidWrap = renderInlineVideo(item.filename, item.playbackOptions || {}, item.cornerRadius);
      wrapper.appendChild(vidWrap);
    } else if (type === 'rich-text-component') {
      applyBackgroundStyle(wrapper, item.background);
      applyBorderAndShadow(wrapper, item);
      const rtcEl = renderRichText(item);
      wrapper.appendChild(rtcEl);
    } else if (type === 'icon-component') {
      applyBackgroundStyle(wrapper, item.background);
      applyBorderAndShadow(wrapper, item);
      const iconEl = document.createElement('div');
      iconEl.className = 'icon-comp-btn';
      if (item.actionDefinition) iconEl.classList.add('has-action');

      const tint = normalizeHex(item.tintColor || 'F78F2A');
      if (item.icon && item.icon.standard && item.icon.standard.identifier) {
        iconEl.innerHTML = createStandardIconSvg(item.icon.standard.identifier, tint);
      } else if (item.icon && item.icon.custom && item.icon.custom.path) {
        const cImg = document.createElement('img');
        cImg.src = resolveAssetUrl(item.icon.custom.path);
        cImg.style.width = '62%';
        cImg.style.height = '62%';
        cImg.style.objectFit = 'contain';
        iconEl.appendChild(cImg);
      }
      wrapper.appendChild(iconEl);
    } else if (type === 'hotspot-component') {
      const hs = document.createElement('div');
      hs.className = 'hotspot-box';
      wrapper.appendChild(hs);
    } else if (type === 'compare-component') {
      const cmpEl = renderCompareComponent(item, boxW, boxH);
      wrapper.appendChild(cmpEl);
    }

    if (item.actionDefinition) {
      wrapper.classList.add('has-action');
      wrapper.addEventListener('click', (e) => {
        e.stopPropagation();
        handleActionDefinition(item.actionDefinition);
      });
    }

    return wrapper;
  }

  function renderInlineVideo(filename, playbackOptions, cornerRadius) {
    const wrap = document.createElement('div');
    wrap.className = 'freeform-video-wrap';
    if (cornerRadius) wrap.style.borderRadius = `${cornerRadius}px`;

    const video = document.createElement('video');
    video.playsInline = true;
    const fallback = getRemoteFallbackUrl(filename);
    video.onerror = function () {
      if (fallback && video.src !== fallback) video.src = fallback;
    };
    video.src = resolveAssetUrl(filename);

    const shouldLoop = Boolean(playbackOptions.shouldLoop);
    const shouldAutoPlay = Boolean(playbackOptions.shouldAutoPlay);
    const startMuted = playbackOptions.shouldStartMuted !== false;
    video.loop = shouldLoop;
    video.muted = startMuted;

    const centerPlay = document.createElement('div');
    centerPlay.className = 'video-center-play';
    centerPlay.innerHTML = `<div class="video-center-play-icon">${createStandardIconSvg('play', '#FFFFFF')}</div>`;

    const updatePlayOverlay = () => {
      if (video.paused) {
        centerPlay.classList.remove('hidden');
      } else {
        centerPlay.classList.add('hidden');
      }
    };

    video.addEventListener('play', updatePlayOverlay);
    video.addEventListener('pause', updatePlayOverlay);
    video.addEventListener('ended', updatePlayOverlay);

    centerPlay.addEventListener('click', (e) => {
      e.stopPropagation();
      video.play().catch(() => {});
    });

    video.addEventListener('click', (e) => {
      e.stopPropagation();
      if (video.paused) video.play().catch(() => {});
      else video.pause();
    });

    wrap.appendChild(video);
    wrap.appendChild(centerPlay);

    // Optional Mute & Fullscreen Controls
    if (playbackOptions.showsMuteButton || playbackOptions.showsFullScreenButton || !shouldAutoPlay) {
      const ctrlBar = document.createElement('div');
      ctrlBar.className = 'video-controls-overlay';

      const leftGroup = document.createElement('div');
      if (playbackOptions.showsMuteButton !== false) {
        const muteBtn = document.createElement('button');
        muteBtn.className = 'video-ctrl-btn';
        muteBtn.title = 'Toggle Audio';
        const syncMuteIcon = () => {
          muteBtn.innerHTML = video.muted
            ? `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="23" y1="9" x2="17" y2="15"></line><line x1="17" y1="9" x2="23" y2="15"></line></svg>`
            : `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>`;
        };
        syncMuteIcon();
        muteBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          video.muted = !video.muted;
          syncMuteIcon();
        });
        leftGroup.appendChild(muteBtn);
      }
      ctrlBar.appendChild(leftGroup);

      const rightGroup = document.createElement('div');
      if (playbackOptions.showsFullScreenButton) {
        const fsBtn = document.createElement('button');
        fsBtn.className = 'video-ctrl-btn';
        fsBtn.title = 'Fullscreen Video';
        fsBtn.innerHTML = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>`;
        fsBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (video.requestFullscreen) video.requestFullscreen();
          else if (video.webkitRequestFullscreen) video.webkitRequestFullscreen();
        });
        rightGroup.appendChild(fsBtn);
      }
      ctrlBar.appendChild(rightGroup);
      wrap.appendChild(ctrlBar);
    }

    if (shouldAutoPlay) {
      centerPlay.classList.add('hidden');
      setTimeout(() => {
        video.play().catch(() => {
          // If unmuted autoplay was blocked by browser policy, fallback to muted autoplay
          video.muted = true;
          video.play().catch(() => {
            centerPlay.classList.remove('hidden');
          });
        });
      }, 30);
    }

    return wrap;
  }

  function renderRichText(item) {
    const tb = item.textBlock || {};
    const baseStyleName = tb.style || 'Body';
    const baseFormat = TEXT_STYLES[baseStyleName] || TEXT_STYLES.Body || {};
    const blockOverrides = tb.styleOverrides || {};

    const container = document.createElement('div');
    container.className = 'rtc-container';

    if (item.padding) {
      container.style.padding = `${item.padding}px`;
    }

    const vAlign = tb.verticalAlignment || 'top';
    if (vAlign === 'center') container.style.justifyContent = 'center';
    else if (vAlign === 'bottom') container.style.justifyContent = 'flex-end';
    else container.style.justifyContent = 'flex-start';

    const spacing = tb.spacing || {};
    const lineSpacing = spacing.line || 0;
    const paraSpacing = spacing.paragraph || 0;
    const charSpacing = spacing.character || 0;

    const paragraphs = tb.paragraphs || [];
    paragraphs.forEach((para, pIdx) => {
      const pEl = document.createElement('div');
      pEl.className = 'rtc-para';

      const hAlign = para.horizontalAlignment || tb.horizontalAlignment || 'left';
      pEl.style.textAlign = hAlign;

      if (pIdx < paragraphs.length - 1 && paraSpacing) {
        pEl.style.marginBottom = `${paraSpacing}px`;
      }

      const runs = para.textRuns || [];
      let totalText = '';

      runs.forEach((run, rIdx) => {
        const runStyleName = run.style || baseStyleName;
        const runBase = TEXT_STYLES[runStyleName] || baseFormat;
        const runOverrides = run.styleOverrides || {};

        const fontSize = runOverrides.fontSize || blockOverrides.fontSize || runBase.fontSize || 18;
        const fontWeightName = runOverrides.fontWeight || blockOverrides.fontWeight || runBase.fontWeight || 'Regular';
        const fontWeight = FONT_WEIGHTS[fontWeightName] || 400;
        const textColor = normalizeHex(
          runOverrides.textColor || blockOverrides.textColor || runBase.textColor || '000000'
        );
        const fontFamilyRaw = runOverrides.fontFamily || blockOverrides.fontFamily || runBase.fontFamily || 'Montserrat';
        const fontFamily = fontFamilyRaw.toLowerCase().includes('oswald')
          ? "'Oswald', sans-serif"
          : "'Montserrat', sans-serif";

        const span = document.createElement('span');
        span.style.fontSize = `${fontSize}px`;
        span.style.fontWeight = String(fontWeight);
        span.style.color = textColor;
        span.style.fontFamily = fontFamily;

        // Calculate line-height cleanly from fontSize + lineSpacing
        const lineHeightPx = Math.max(fontSize * 1.18 + lineSpacing, fontSize * 0.95);
        span.style.lineHeight = `${lineHeightPx}px`;

        if (charSpacing) {
          span.style.letterSpacing = `${charSpacing * 0.05}em`;
        }

        let txt = run.text || '';
        // Strip a single trailing newline at the end of a paragraph to avoid double breaks
        if (rIdx === runs.length - 1 && txt.endsWith('\n')) {
          txt = txt.slice(0, -1);
        }
        totalText += txt;
        span.textContent = txt;
        pEl.appendChild(span);
      });

      if (!totalText.trim()) {
        const defaultFs = blockOverrides.fontSize || baseFormat.fontSize || 18;
        pEl.style.minHeight = `${defaultFs * 0.85}px`;
      }

      container.appendChild(pEl);
    });

    return container;
  }

  function renderCompareComponent(item, boxW, boxH) {
    const wrap = document.createElement('div');
    wrap.className = 'compare-wrapper';

    const content = item.content || {};
    const firstImgObj = content.firstMedia && content.firstMedia.mediaType && content.firstMedia.mediaType.image;
    const secondImgObj = content.secondMedia && content.secondMedia.mediaType && content.secondMedia.mediaType.image;

    // Layer 2 (Right / Underneath full layer)
    const secondLayer = document.createElement('div');
    secondLayer.className = 'compare-layer';
    if (secondImgObj) {
      secondLayer.appendChild(createTransformedCompareImage(secondImgObj, boxW, boxH));
    }
    const secondButtons = (content.secondButtonOverlay && content.secondButtonOverlay.items) || [];
    secondButtons.forEach((btn) => {
      const bEl = renderButtonOverlayItem(btn, boxW, boxH);
      if (bEl) secondLayer.appendChild(bEl);
    });

    // Layer 1 (Left / Clipped top layer)
    const firstLayer = document.createElement('div');
    firstLayer.className = 'compare-layer';
    if (firstImgObj) {
      firstLayer.appendChild(createTransformedCompareImage(firstImgObj, boxW, boxH));
    }
    const firstButtons = (content.firstButtonOverlay && content.firstButtonOverlay.items) || [];
    firstButtons.forEach((btn) => {
      const bEl = renderButtonOverlayItem(btn, boxW, boxH);
      if (bEl) firstLayer.appendChild(bEl);
    });

    // Draggable Handle
    const handle = document.createElement('div');
    handle.className = 'compare-handle';
    handle.innerHTML = `
      <div class="compare-handle-knob">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="15 18 9 12 15 6"></polyline>
        </svg>
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="margin-left:-8px">
          <polyline points="9 18 15 12 9 6"></polyline>
        </svg>
      </div>
    `;

    let pos = item.position !== undefined ? item.position : 0.5;
    const setSplit = (p) => {
      pos = Math.max(0.02, Math.min(0.98, p));
      const pct = pos * 100;
      firstLayer.style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
      handle.style.left = `${pct}%`;
    };
    setSplit(pos);

    let dragging = false;
    const updateFromClientX = (clientX) => {
      const rect = wrap.getBoundingClientRect();
      if (!rect.width) return;
      setSplit((clientX - rect.left) / rect.width);
    };

    handle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      dragging = true;
      handle.setPointerCapture(e.pointerId);
    });
    handle.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      updateFromClientX(e.clientX);
    });
    handle.addEventListener('pointerup', (e) => {
      dragging = false;
      handle.releasePointerCapture(e.pointerId);
    });
    wrap.addEventListener('click', (e) => {
      if (e.target.closest('.ingage-overlay-btn')) return;
      updateFromClientX(e.clientX);
    });

    wrap.appendChild(secondLayer);
    wrap.appendChild(firstLayer);
    wrap.appendChild(handle);
    return wrap;
  }

  function createTransformedCompareImage(imgObj, boxW, boxH) {
    const container = document.createElement('div');
    container.className = 'freeform-image-wrap';
    const img = document.createElement('img');
    img.alt = '';
    const tf = imgObj.transformation || {};
    const scale = tf.scale || 1;
    const ox = tf.x || 0;
    const oy = tf.y || 0;

    img.onload = function () {
      const nw = img.naturalWidth || boxW;
      const nh = img.naturalHeight || boxH;
      const arImg = nw / nh;
      const arBox = boxW / (boxH || 1);

      if (arImg > arBox) {
        img.style.height = `${boxH * scale}px`;
        img.style.width = 'auto';
      } else {
        img.style.width = `${boxW * scale}px`;
        img.style.height = 'auto';
      }
      const tx = ox * boxW;
      const ty = oy * boxH;
      img.style.transform = `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px))`;
    };

    const fallback = getRemoteFallbackUrl(imgObj.filename);
    img.onerror = function () {
      if (fallback && img.src !== fallback) img.src = fallback;
    };
    img.src = resolveAssetUrl(imgObj.filename);
    container.appendChild(img);
    return container;
  }

  function renderButtonOverlayItem(btn, canvasW, canvasH) {
    const btnEl = document.createElement('div');
    const style = btn.buttonStyle || 'ingage';
    btnEl.className = `ingage-overlay-btn style-${style}`;
    if (btn.showPulseAnimation && style !== 'hotspot') {
      btnEl.classList.add('pulse');
    }

    const xPx = (btn.x || 0) * canvasW;
    const yPx = (btn.y || 0) * canvasH;
    btnEl.style.left = `${xPx}px`;
    btnEl.style.top = `${yPx}px`;

    if (style === 'hotspot') {
      const w = btn.width || 120;
      const h = btn.height || 120;
      btnEl.style.width = `${w}px`;
      btnEl.style.height = `${h}px`;
      btnEl.title = btn.buttonName || 'Open Link';
    } else if (style === 'text') {
      btnEl.textContent = btn.buttonLabel || btn.buttonName || 'Open';
    } else {
      // 'ingage' icon + optional label pill
      const iconCircle = document.createElement('div');
      iconCircle.className = 'btn-icon-circle';
      const iconTint = normalizeHex(btn.color || '#F78F2A');
      const strokeColor = iconTint.toUpperCase() === '#FFFFFF' ? '#F78F2A' : iconTint;
      iconCircle.innerHTML = createStandardIconSvg(btn.icon || 'plusSign', strokeColor);
      btnEl.appendChild(iconCircle);

      if (btn.buttonLabel) {
        btnEl.classList.add('has-label');
        const lbl = document.createElement('span');
        lbl.className = 'btn-label-text';
        lbl.textContent = btn.buttonLabel;
        btnEl.appendChild(lbl);
      }
    }

    btnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      handleLegacyButtonType(btn.buttonType || {});
    });

    return btnEl;
  }

  function renderGalleryPage(page) {
    const pageEl = document.createElement('div');
    pageEl.className = 'gallery-page';
    const baseColor = (page.theme && page.theme.baseColor) || '#F78F2A';
    pageEl.style.backgroundColor = normalizeHex(baseColor);

    if (page.headingText && page.headingText.text) {
      const headerEl = document.createElement('div');
      headerEl.className = 'gallery-page-header';
      headerEl.textContent = page.headingText.text;
      if (page.headingText.textColor) {
        headerEl.style.color = normalizeHex(page.headingText.textColor);
      }
      pageEl.appendChild(headerEl);
    }

    const gridEl = document.createElement('div');
    gridEl.className = 'gallery-page-grid';
    const items = (page.gallery && page.gallery.items) || [];
    const carouselItems = items
      .map((it) => {
        const imgObj = it.media && it.media.mediaType && it.media.mediaType.image;
        return imgObj ? { imagePath: imgObj.filename, caption: '' } : null;
      })
      .filter(Boolean);

    items.forEach((it, idx) => {
      const itemEl = document.createElement('div');
      itemEl.className = 'gallery-grid-item';
      itemEl.style.left = `${(it.x || 0) * 100}%`;
      itemEl.style.top = `${(it.y || 0) * 100}%`;
      itemEl.style.width = `${(it.width || 0.3) * 100}%`;
      itemEl.style.height = `${(it.height || 0.3) * 100}%`;

      const imgObj = it.media && it.media.mediaType && it.media.mediaType.image;
      if (imgObj) {
        const img = document.createElement('img');
        img.src = resolveAssetUrl(imgObj.filename);
        itemEl.appendChild(img);
        itemEl.addEventListener('click', () => {
          openCarouselModal({
            title: { text: 'Gallery' },
            items: carouselItems,
            initialIndex: idx,
          });
        });
      }
      gridEl.appendChild(itemEl);
    });

    pageEl.appendChild(gridEl);
    return pageEl;
  }

  function renderVideoPage(page) {
    const pageEl = document.createElement('div');
    pageEl.className = 'ingage-page';
    const baseColor = (page.theme && page.theme.baseColor) || '#000000';
    pageEl.style.backgroundColor = normalizeHex(baseColor);

    const vidObj = page.video || {};
    const pb = vidObj.playbackOptions || {};
    const vidWrap = renderInlineVideo(vidObj.videoFilename, {
      shouldAutoPlay: pb.playsOnPage !== false,
      shouldLoop: false,
      shouldStartMuted: false,
      showsMuteButton: true,
      showsFullScreenButton: true,
    });
    pageEl.appendChild(vidWrap);
    return pageEl;
  }

  // ================= ACTIONS, POPUPS & MODALS =================

  function handleActionDefinition(ad) {
    if (!ad) return;
    if (ad.gotoPage && ad.gotoPage.model && ad.gotoPage.model.destination) {
      const targetId = ad.gotoPage.model.destination.pageId;
      navigateToPageId(targetId);
    } else if (ad.showPopup && ad.showPopup.model && ad.showPopup.model.page) {
      openStagePopup(ad.showPopup.model.page);
    } else if (ad.legacyCarousel && ad.legacyCarousel.model && ad.legacyCarousel.model.legacyModel) {
      openCarouselModal(ad.legacyCarousel.model.legacyModel);
    } else if (ad.legacyMediaModal && ad.legacyMediaModal.model && ad.legacyMediaModal.model.legacyModel) {
      openMediaModal(ad.legacyMediaModal.model.legacyModel);
    } else if (ad.openWebsite && ad.openWebsite.model && ad.openWebsite.model.url) {
      window.open(ad.openWebsite.model.url, '_blank', 'noopener,noreferrer');
    }
  }

  function handleLegacyButtonType(buttonType) {
    if (!buttonType) return;
    if (buttonType.navigation && buttonType.navigation.destination) {
      navigateToPageId(buttonType.navigation.destination.pageId);
    } else if (buttonType.media) {
      openMediaModal(buttonType.media);
    } else if (buttonType.readme) {
      openReadmeModal(buttonType.readme);
    } else if (buttonType.file) {
      openPdfModal(buttonType.file);
    } else if (buttonType.web && buttonType.web.urlString) {
      window.open(buttonType.web.urlString, '_blank', 'noopener,noreferrer');
    }
  }

  function openStagePopup(popupPage) {
    popupLayerEl.innerHTML = '';
    popupLayerEl.classList.remove('hidden');

    const popW = (popupPage.size && popupPage.size.width) || 854;
    const popH = (popupPage.size && popupPage.size.height) || 640;
    const opts = popupPage.popupOptions || {};

    const card = document.createElement('div');
    card.className = 'popup-card';
    card.style.width = `${popW}px`;
    card.style.height = `${popH}px`;
    card.style.borderRadius = `${opts.cornerRadius !== undefined ? opts.cornerRadius : 8}px`;

    if (opts.shadow) {
      const s = opts.shadow;
      card.style.boxShadow = `${s.offsetX || 0}px ${s.offsetY || 2}px ${s.blur || 20}px rgba(0,0,0,${s.opacity || 0.35})`;
    } else {
      card.style.boxShadow = '0 12px 40px rgba(0,0,0,0.45)';
    }

    const renderedPopupPage = renderFreeformPage(popupPage, popW, popH);
    card.appendChild(renderedPopupPage);

    if (opts.closeButton !== false) {
      const closeBtn = document.createElement('button');
      closeBtn.className = 'popup-close-btn';
      closeBtn.innerHTML = '&times;';
      closeBtn.title = 'Close Popup (Esc)';
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeStagePopup();
      });
      card.appendChild(closeBtn);
    }

    card.addEventListener('click', (e) => e.stopPropagation());
    popupLayerEl.addEventListener('click', closeStagePopup, { once: true });
    popupLayerEl.appendChild(card);
  }

  function closeStagePopup() {
    popupLayerEl.classList.add('hidden');
    popupLayerEl.innerHTML = '';
  }

  function openCarouselModal(carouselModel) {
    const items = carouselModel.items || [];
    if (!items.length) return;

    let idx = carouselModel.initialIndex || 0;
    const titleText =
      (carouselModel.title && carouselModel.title.text) ||
      FLAT_PAGES[currentGlobalIndex].sectionName ||
      'Photo Gallery';

    modalOverlay.innerHTML = '';
    modalOverlay.classList.remove('hidden');

    const modal = document.createElement('div');
    modal.className = 'carousel-modal';
    modal.addEventListener('click', (e) => e.stopPropagation());

    const header = document.createElement('div');
    header.className = 'carousel-header';
    const titleWrap = document.createElement('div');
    const titleSpan = document.createElement('span');
    titleSpan.className = 'carousel-title';
    titleSpan.textContent = titleText;
    const counterSpan = document.createElement('span');
    counterSpan.className = 'carousel-counter';
    titleWrap.appendChild(titleSpan);
    titleWrap.appendChild(counterSpan);

    const closeBtn = document.createElement('button');
    closeBtn.className = 'modal-close-btn';
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', closeModalOverlay);

    header.appendChild(titleWrap);
    header.appendChild(closeBtn);

    const stage = document.createElement('div');
    stage.className = 'carousel-stage';

    const prevArrow = document.createElement('button');
    prevArrow.className = 'nav-arrow nav-arrow-prev';
    prevArrow.innerHTML = `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="15 18 9 12 15 6"></polyline></svg>`;

    const nextArrow = document.createElement('button');
    nextArrow.className = 'nav-arrow nav-arrow-next';
    nextArrow.innerHTML = `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"></polyline></svg>`;

    const mainImg = document.createElement('img');
    const captionEl = document.createElement('div');
    captionEl.className = 'carousel-caption hidden';

    stage.appendChild(prevArrow);
    stage.appendChild(mainImg);
    stage.appendChild(captionEl);
    stage.appendChild(nextArrow);

    const thumbsBar = document.createElement('div');
    thumbsBar.className = 'carousel-thumbs';
    const thumbEls = items.map((it, i) => {
      const t = document.createElement('div');
      t.className = 'carousel-thumb';
      const tImg = document.createElement('img');
      tImg.loading = 'lazy';
      const fb = getRemoteFallbackUrl(it.imagePath);
      tImg.onerror = () => {
        if (fb && tImg.src !== fb) tImg.src = fb;
      };
      tImg.src = resolveAssetUrl(it.imagePath);
      t.appendChild(tImg);
      t.addEventListener('click', () => showSlide(i));
      thumbsBar.appendChild(t);
      return t;
    });

    function showSlide(newIdx) {
      idx = (newIdx + items.length) % items.length;
      const item = items[idx];
      const fb = getRemoteFallbackUrl(item.imagePath);
      mainImg.onerror = () => {
        if (fb && mainImg.src !== fb) mainImg.src = fb;
      };
      mainImg.src = resolveAssetUrl(item.imagePath);
      counterSpan.textContent = `${idx + 1} / ${items.length}`;

      if (item.caption && item.caption.trim()) {
        captionEl.textContent = item.caption;
        captionEl.classList.remove('hidden');
      } else {
        captionEl.classList.add('hidden');
      }

      thumbEls.forEach((el, i) => {
        el.classList.toggle('active', i === idx);
      });
      if (thumbEls[idx]) {
        thumbEls[idx].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }

    prevArrow.addEventListener('click', () => showSlide(idx - 1));
    nextArrow.addEventListener('click', () => showSlide(idx + 1));

    modal._carouselKeyHandler = (e) => {
      if (e.key === 'ArrowLeft') {
        e.stopPropagation();
        showSlide(idx - 1);
      } else if (e.key === 'ArrowRight') {
        e.stopPropagation();
        showSlide(idx + 1);
      }
    };

    modal.appendChild(header);
    modal.appendChild(stage);
    if (items.length > 1) {
      modal.appendChild(thumbsBar);
    } else {
      prevArrow.classList.add('hidden');
      nextArrow.classList.add('hidden');
    }

    modalOverlay.appendChild(modal);
    showSlide(idx);
  }

  function openMediaModal(mediaModal) {
    modalOverlay.innerHTML = '';
    modalOverlay.classList.remove('hidden');

    const card = document.createElement('div');
    card.className = 'media-modal';
    card.addEventListener('click', (e) => e.stopPropagation());

    const closeBtn = document.createElement('button');
    closeBtn.className = 'modal-close-btn media-modal-top-close';
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', closeModalOverlay);
    card.appendChild(closeBtn);

    const body = document.createElement('div');
    body.className = 'media-modal-body';

    const mediaType = (mediaModal.media && mediaModal.media.mediaType) || {};
    if (mediaType.image) {
      const img = document.createElement('img');
      const fn = mediaType.image.filename;
      const fb = getRemoteFallbackUrl(fn);
      img.onerror = () => {
        if (fb && img.src !== fb) img.src = fb;
      };
      img.src = resolveAssetUrl(fn);
      body.appendChild(img);
    } else if (mediaType.video) {
      const vid = document.createElement('video');
      vid.controls = true;
      vid.autoplay = true;
      vid.playsInline = true;
      const fn = mediaType.video.videoFilename;
      const fb = getRemoteFallbackUrl(fn);
      vid.onerror = () => {
        if (fb && vid.src !== fb) vid.src = fb;
      };
      vid.src = resolveAssetUrl(fn);
      body.appendChild(vid);
    }
    card.appendChild(body);

    const hText = mediaModal.showHeading && mediaModal.headingText && mediaModal.headingText.text;
    const bText = mediaModal.showBody && mediaModal.bodyText && mediaModal.bodyText.text;
    if ((hText && hText.trim()) || (bText && bText.trim())) {
      const textWrap = document.createElement('div');
      textWrap.className = 'media-modal-text';
      if (hText && hText.trim()) {
        const h3 = document.createElement('h3');
        h3.textContent = hText;
        textWrap.appendChild(h3);
      }
      if (bText && bText.trim()) {
        const p = document.createElement('p');
        p.textContent = bText;
        textWrap.appendChild(p);
      }
      card.appendChild(textWrap);
    }

    modalOverlay.appendChild(card);
  }

  function openReadmeModal(readmeObj) {
    modalOverlay.innerHTML = '';
    modalOverlay.classList.remove('hidden');

    const card = document.createElement('div');
    card.className = 'readme-modal';
    card.addEventListener('click', (e) => e.stopPropagation());

    const label = (readmeObj.text && readmeObj.text.text) || '';
    const h3 = document.createElement('h3');
    h3.textContent = label;
    card.appendChild(h3);

    modalOverlay.appendChild(card);
  }

  function openPdfModal(fileObj) {
    modalOverlay.innerHTML = '';
    modalOverlay.classList.remove('hidden');

    const pdfUrl = resolveAssetUrl(fileObj.filename);
    const title = fileObj.originalFilename || 'Document.pdf';

    const modal = document.createElement('div');
    modal.className = 'pdf-modal';
    modal.addEventListener('click', (e) => e.stopPropagation());

    const header = document.createElement('div');
    header.className = 'carousel-header';
    header.innerHTML = `
      <div>
        <span class="carousel-title">${title}</span>
        <a href="${pdfUrl}" download="${title}" style="color:var(--primary-color);font-size:13px;font-weight:700;margin-left:14px;text-decoration:none;">Download PDF &darr;</a>
      </div>
    `;
    const closeBtn = document.createElement('button');
    closeBtn.className = 'modal-close-btn';
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', closeModalOverlay);
    header.appendChild(closeBtn);

    const iframe = document.createElement('iframe');
    iframe.src = pdfUrl;

    modal.appendChild(header);
    modal.appendChild(iframe);
    modalOverlay.appendChild(modal);
  }

  function closeModalOverlay() {
    modalOverlay.classList.add('hidden');
    modalOverlay.innerHTML = '';
  }

  modalOverlay.addEventListener('click', closeModalOverlay);

  // ================= NAVIGATION & STORY BAR =================

  function goToGlobalIndex(newIndex, recordHistory = false) {
    if (newIndex < 0 || newIndex >= FLAT_PAGES.length) return;
    if (recordHistory && newIndex !== currentGlobalIndex) {
      navigationHistory.push(currentGlobalIndex);
      backHistoryBtn.classList.remove('hidden');
    }
    currentGlobalIndex = newIndex;
    closeStagePopup();
    closeModalOverlay();
    renderCurrentSlide();
    updateNavigationChrome();
  }

  function navigateToPageId(pageId) {
    const entry = PAGE_BY_ID[pageId];
    if (entry) {
      goToGlobalIndex(entry.globalIndex, true);
    }
  }

  function renderCurrentSlide() {
    stageEl.innerHTML = '';
    const entry = FLAT_PAGES[currentGlobalIndex];
    if (!entry) return;

    const p = entry.page;
    let rendered;
    if (p.type === 'gallery-page') {
      rendered = renderGalleryPage(p);
    } else if (p.type === 'video-page') {
      rendered = renderVideoPage(p);
    } else {
      rendered = renderFreeformPage(p, STAGE_W, STAGE_H);
    }
    stageEl.appendChild(rendered);
  }

  function buildStoryBarAndTOC() {
    sectionTabsEl.innerHTML = '';
    tocContent.innerHTML = '';

    SECTIONS.forEach((sec, sIdx) => {
      // Story Bar Tab
      const tab = document.createElement('button');
      tab.className = 'section-tab';
      tab.dataset.sectionIndex = String(sIdx);

      const labelSpan = document.createElement('span');
      labelSpan.textContent = sec.name;
      tab.appendChild(labelSpan);

      if (sec.pages.length > 1) {
        const dotsWrap = document.createElement('div');
        dotsWrap.className = 'section-tab-dots';
        sec.pages.forEach((_, pIdx) => {
          const d = document.createElement('span');
          d.className = 'section-tab-dot';
          d.dataset.pageIndex = String(pIdx);
          dotsWrap.appendChild(d);
        });
        tab.appendChild(dotsWrap);
      }

      tab.addEventListener('click', () => {
        const firstEntry = FLAT_PAGES.find((e) => e.sectionIndex === sIdx);
        if (firstEntry) goToGlobalIndex(firstEntry.globalIndex, false);
      });
      sectionTabsEl.appendChild(tab);

      // TOC Section Grid
      const secBlock = document.createElement('div');
      secBlock.className = 'toc-section-block';
      const h3 = document.createElement('h3');
      h3.textContent = `${sec.name} (${sec.pages.length})`;
      secBlock.appendChild(h3);

      const grid = document.createElement('div');
      grid.className = 'toc-pages-grid';

      sec.pages.forEach((p, pIdx) => {
        const entry = PAGE_BY_ID[p.id];
        const card = document.createElement('div');
        card.className = 'toc-page-card';
        card.dataset.globalIndex = String(entry.globalIndex);

        const img = document.createElement('img');
        img.loading = 'lazy';
        img.src = resolveAssetUrl(p.thumbnail);
        card.appendChild(img);

        const badge = document.createElement('span');
        badge.className = 'toc-page-badge';
        badge.textContent = sec.pages.length > 1 ? `${sIdx + 1}.${pIdx + 1}` : `${sIdx + 1}`;
        card.appendChild(badge);

        card.addEventListener('click', () => {
          tocOverlay.classList.add('hidden');
          goToGlobalIndex(entry.globalIndex, false);
        });
        grid.appendChild(card);
      });

      secBlock.appendChild(grid);
      tocContent.appendChild(secBlock);
    });
  }

  function updateNavigationChrome() {
    const entry = FLAT_PAGES[currentGlobalIndex];
    if (!entry) return;

    pageCounterEl.textContent = `${currentGlobalIndex + 1} / ${FLAT_PAGES.length}`;
    prevBtn.disabled = currentGlobalIndex === 0;
    nextBtn.disabled = currentGlobalIndex === FLAT_PAGES.length - 1;

    // Highlight active section tab & sub-dot
    const tabs = sectionTabsEl.querySelectorAll('.section-tab');
    tabs.forEach((tab) => {
      const sIdx = Number(tab.dataset.sectionIndex);
      const isCurrentSec = sIdx === entry.sectionIndex;
      tab.classList.toggle('active', isCurrentSec);
      if (isCurrentSec) {
        tab.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
      const dots = tab.querySelectorAll('.section-tab-dot');
      dots.forEach((d) => {
        d.classList.toggle('current', isCurrentSec && Number(d.dataset.pageIndex) === entry.pageIndexInSection);
      });
    });

    // Sub-page dots pill at bottom of viewport
    const currentSec = SECTIONS[entry.sectionIndex];
    if (currentSec && currentSec.pages.length > 1) {
      subpageDotsEl.classList.remove('hidden');
      subpageDotsEl.innerHTML = '';
      currentSec.pages.forEach((p, pIdx) => {
        const dot = document.createElement('button');
        dot.className = 'subpage-dot' + (pIdx === entry.pageIndexInSection ? ' active' : '');
        dot.title = `${currentSec.name} - Slide ${pIdx + 1}`;
        dot.addEventListener('click', () => {
          const target = PAGE_BY_ID[p.id];
          if (target) goToGlobalIndex(target.globalIndex, false);
        });
        subpageDotsEl.appendChild(dot);
      });
    } else {
      subpageDotsEl.classList.add('hidden');
    }

    // Highlight active card in TOC
    const tocCards = tocContent.querySelectorAll('.toc-page-card');
    tocCards.forEach((c) => {
      c.classList.toggle('active', Number(c.dataset.globalIndex) === currentGlobalIndex);
    });
  }

  // ================= SCALING & EVENT LISTENERS =================

  function updateStageScale() {
    const vw = viewportEl.clientWidth;
    const vh = viewportEl.clientHeight;
    const padX = 24;
    const padY = 24;
    const scaleX = Math.max(0.2, (vw - padX) / STAGE_W);
    const scaleY = Math.max(0.2, (vh - padY) / STAGE_H);
    const scale = Math.min(scaleX, scaleY);
    document.documentElement.style.setProperty('--stage-scale', scale.toFixed(4));
  }

  window.addEventListener('resize', updateStageScale);

  prevBtn.addEventListener('click', () => goToGlobalIndex(currentGlobalIndex - 1));
  nextBtn.addEventListener('click', () => goToGlobalIndex(currentGlobalIndex + 1));

  backHistoryBtn.addEventListener('click', () => {
    if (navigationHistory.length > 0) {
      const prevIdx = navigationHistory.pop();
      if (navigationHistory.length === 0) backHistoryBtn.classList.add('hidden');
      goToGlobalIndex(prevIdx, false);
    }
  });

  tocBtn.addEventListener('click', () => {
    tocOverlay.classList.toggle('hidden');
  });
  tocCloseBtn.addEventListener('click', () => {
    tocOverlay.classList.add('hidden');
  });

  fullscreenBtn.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  });

  window.addEventListener('keydown', (e) => {
    // If modal is open
    if (!modalOverlay.classList.contains('hidden')) {
      if (e.key === 'Escape') {
        closeModalOverlay();
        return;
      }
      const carouselModal = modalOverlay.querySelector('.carousel-modal');
      if (carouselModal && carouselModal._carouselKeyHandler) {
        carouselModal._carouselKeyHandler(e);
      }
      return;
    }

    // If TOC is open
    if (!tocOverlay.classList.contains('hidden')) {
      if (e.key === 'Escape' || e.key === 't' || e.key === 'T') {
        tocOverlay.classList.add('hidden');
      }
      return;
    }

    // If Stage Popup is open
    if (!popupLayerEl.classList.contains('hidden')) {
      if (e.key === 'Escape') {
        closeStagePopup();
      }
      return;
    }

    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') {
      e.preventDefault();
      goToGlobalIndex(currentGlobalIndex + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
      e.preventDefault();
      goToGlobalIndex(currentGlobalIndex - 1);
    } else if (e.key === 't' || e.key === 'T') {
      tocOverlay.classList.toggle('hidden');
    } else if (e.key === 'f' || e.key === 'F') {
      fullscreenBtn.click();
    }
  });

  // Initialize Presentation
  buildStoryBarAndTOC();
  updateStageScale();
  goToGlobalIndex(0, false);
})();
