(function () {
    // Mobile Menu Toggle
    const mobileBtn = document.getElementById('mobile-menu-btn');
    const mainNav = document.getElementById('main-nav');
    if (mobileBtn && mainNav) {
        mobileBtn.addEventListener('click', () => {
            mainNav.classList.toggle('open');
        });
        mainNav.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => mainNav.classList.remove('open'));
        });
    }

    // Component Hotspot Explorer Data
    const COMPONENT_DATA = {
        doors: {
            badge: 'COMPONENT 01 / 09',
            title: 'Doors & Custom Trim',
            desc: 'Solid-core interior doors, custom baseboards, window casings, and architectural crown molding crafted to match your existing upstairs millwork seamlessly.'
        },
        hvac: {
            badge: 'COMPONENT 02 / 09',
            title: 'HVAC & Climate Control',
            desc: 'Properly balanced supply and return ductwork extensions ensuring year-round heating and cooling comfort across every finished zone of your basement.'
        },
        ceilings: {
            badge: 'COMPONENT 03 / 09',
            title: 'Custom Ceilings & Access',
            desc: 'Choose from smooth painted drywall ceilings, custom tray ceilings with recessed lighting, acoustic drop ceilings, or industrial loft-style open ceilings.'
        },
        cabinets: {
            badge: 'COMPONENT 04 / 09',
            title: 'Custom Cabinets & Wet Bars',
            desc: 'Built-to-order cabinetry, quartz or granite countertops, beverage centers, and custom entertainment built-ins tailored to how your family hosts.'
        },
        flooring: {
            badge: 'COMPONENT 05 / 09',
            title: 'Waterproof Below-Grade Flooring',
            desc: '100% waterproof luxury vinyl plank (LVP), insulated subflooring, plush stain-resistant carpeting, and durable rubber gym flooring designed for concrete slabs.'
        },
        painting: {
            badge: 'COMPONENT 06 / 09',
            title: 'Designer Painting & Finishes',
            desc: 'Smooth, seamless wall finishing painted in your choice of designer colors—never plastic institutional panels with unsightly divider strips.'
        },
        walls: {
            badge: 'COMPONENT 07 / 09',
            title: 'The Matrix Forever Wall™ System',
            desc: 'Galvanized steel framing, high-density closed-cell spray foam insulation, and GREENGUARD certified Purple Board with 400% less water absorption.'
        },
        electrical: {
            badge: 'COMPONENT 08 / 09',
            title: 'Code-Compliant Electrical',
            desc: 'Licensed electrical installation including sub-panels, GFCI/AFCI protection, media wiring, HDMI/Ethernet runs, and dedicated appliance circuits.'
        },
        lighting: {
            badge: 'COMPONENT 09 / 09',
            title: 'Recessed & Accent LED Lighting',
            desc: 'Multi-zone dimmable LED recessed lighting, pendant bar fixtures, and sconce lighting that turn a dark basement into a bright, inviting level of your home.'
        }
    };

    const compBadge = document.getElementById('comp-badge');
    const compTitle = document.getElementById('comp-title');
    const compDesc = document.getElementById('comp-desc');
    const compPins = document.querySelectorAll('.hotspot-pin[data-component]');
    const compPills = document.querySelectorAll('.comp-pill[data-component]');

    function selectComponent(key) {
        const info = COMPONENT_DATA[key];
        if (!info) return;
        compBadge.textContent = info.badge;
        compTitle.textContent = info.title;
        compDesc.textContent = info.desc;
        compPins.forEach(p => p.classList.toggle('active', p.dataset.component === key));
        compPills.forEach(p => p.classList.toggle('active', p.dataset.component === key));
    }

    compPins.forEach(pin => {
        pin.addEventListener('click', e => {
            e.stopPropagation();
            selectComponent(pin.dataset.component);
        });
    });
    compPills.forEach(pill => {
        pill.addEventListener('click', () => selectComponent(pill.dataset.component));
    });

    // Before/After Drag Slider
    document.querySelectorAll('[data-ba-slider]').forEach(slider => {
        const beforeLayer = slider.querySelector('.ba-before-layer');
        const beforeImg = slider.querySelector('.ba-before-img');
        const handle = slider.querySelector('.ba-handle');
        let dragging = false;

        function syncImageWidth() {
            if (beforeImg) {
                beforeImg.style.width = slider.clientWidth + 'px';
            }
        }
        window.addEventListener('resize', syncImageWidth);
        syncImageWidth();

        function setPct(clientX) {
            const rect = slider.getBoundingClientRect();
            const relX = Math.max(0, Math.min(rect.width, clientX - rect.left));
            const pct = (relX / rect.width) * 100;
            beforeLayer.style.width = pct + '%';
            handle.style.left = pct + '%';
            handle.setAttribute('aria-valuenow', Math.round(pct));
        }

        slider.addEventListener('pointerdown', e => {
            if (e.target.closest('.hotspot-pin')) return;
            dragging = true;
            syncImageWidth();
            slider.setPointerCapture(e.pointerId);
            setPct(e.clientX);
        });
        slider.addEventListener('pointermove', e => {
            if (!dragging) return;
            setPct(e.clientX);
        });
        slider.addEventListener('pointerup', () => { dragging = false; });
        slider.addEventListener('pointercancel', () => { dragging = false; });
    });

    // Forever Wall 3-Step Switcher
    const fwTabs = document.querySelectorAll('.fw-tab[data-fw-step]');
    const fwPanes = document.querySelectorAll('.fw-pane[data-fw-pane]');
    fwTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const step = tab.dataset.fwStep;
            fwTabs.forEach(t => t.classList.toggle('active', t === tab));
            fwPanes.forEach(pane => {
                const isActive = pane.dataset.fwPane === step;
                pane.classList.toggle('active', isActive);
                if (!isActive) {
                    pane.querySelectorAll('video').forEach(v => v.pause());
                }
            });
        });
    });

    // Portfolio Specialty Category Tabs & Photo Grid
    const portfolioData = window.MATRIX_PORTFOLIO || {};
    const categoryNames = Object.keys(portfolioData);
    const tabsContainer = document.getElementById('portfolio-category-tabs');
    const photoGrid = document.getElementById('portfolio-photo-grid');

    let currentGalleryList = [];
    let currentGalleryIdx = 0;
    const lbModal = document.getElementById('modal-lightbox');
    const lbImg = document.getElementById('lightbox-image');
    const lbNav = document.getElementById('lightbox-nav');
    const lbCounter = document.getElementById('lb-counter');

    function openLightboxGallery(photos, startIndex) {
        currentGalleryList = photos;
        currentGalleryIdx = startIndex || 0;
        renderLightboxSlide();
        lbModal.classList.add('open');
    }

    function renderLightboxSlide() {
        if (!currentGalleryList.length) return;
        lbImg.src = currentGalleryList[currentGalleryIdx];
        if (currentGalleryList.length > 1) {
            lbNav.style.display = 'flex';
            lbCounter.textContent = `${currentGalleryIdx + 1} / ${currentGalleryList.length}`;
        } else {
            lbNav.style.display = 'none';
        }
    }

    document.getElementById('lb-prev').addEventListener('click', () => {
        if (!currentGalleryList.length) return;
        currentGalleryIdx = (currentGalleryIdx - 1 + currentGalleryList.length) % currentGalleryList.length;
        renderLightboxSlide();
    });
    document.getElementById('lb-next').addEventListener('click', () => {
        if (!currentGalleryList.length) return;
        currentGalleryIdx = (currentGalleryIdx + 1) % currentGalleryList.length;
        renderLightboxSlide();
    });

    function renderPortfolioCategory(catName) {
        const photos = portfolioData[catName] || [];
        tabsContainer.querySelectorAll('.cat-tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.cat === catName);
        });
        photoGrid.innerHTML = '';
        photos.slice(0, 12).forEach((src, idx) => {
            const item = document.createElement('div');
            item.className = 'portfolio-photo-item';
            item.innerHTML = `<img src="${src}" loading="lazy" alt="${catName} Photo ${idx + 1}">`;
            item.addEventListener('click', () => openLightboxGallery(photos, idx));
            photoGrid.appendChild(item);
        });
    }

    if (tabsContainer && categoryNames.length) {
        categoryNames.forEach((cat, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cat-tab-btn' + (idx === 0 ? ' active' : '');
            btn.dataset.cat = cat;
            btn.textContent = cat;
            btn.addEventListener('click', () => renderPortfolioCategory(cat));
            tabsContainer.appendChild(btn);
        });
        renderPortfolioCategory(categoryNames[0]);
    }

    // Featured Project Walkthrough Cards
    const featuredProjects = window.MATRIX_FEATURED_PROJECTS || [];
    const featuredGrid = document.getElementById('featured-projects-grid');
    if (featuredGrid && featuredProjects.length) {
        featuredProjects.forEach(proj => {
            const card = document.createElement('div');
            card.className = 'project-walkthrough-card';
            card.innerHTML = `
                <img src="${proj.cover}" loading="lazy" alt="${proj.id}">
                <div class="project-walkthrough-meta">
                    <span>${proj.id}</span>
                    <span>${proj.count} Photos &rarr;</span>
                </div>
            `;
            card.addEventListener('click', () => {
                if (proj.photos && proj.photos.length) {
                    openLightboxGallery(proj.photos, 0);
                }
            });
            featuredGrid.appendChild(card);
        });
    }

    // Modal & Lightbox Triggers
    function closeAllModals() {
        document.querySelectorAll('.site-modal.open').forEach(m => {
            m.classList.remove('open');
            m.querySelectorAll('video').forEach(v => v.pause());
        });
    }

    document.addEventListener('click', e => {
        if (e.target.closest('[data-close-modal]')) {
            closeAllModals();
            return;
        }
        const modalTrigger = e.target.closest('[data-open-modal]');
        if (modalTrigger) {
            const id = modalTrigger.dataset.openModal;
            const modal = document.getElementById(id);
            if (modal) {
                modal.classList.add('open');
                const v = modal.querySelector('video');
                if (v) v.play().catch(() => {});
            }
            return;
        }
        const vidTrigger = e.target.closest('[data-video-modal]');
        if (vidTrigger) {
            const src = vidTrigger.dataset.videoModal;
            const title = vidTrigger.dataset.videoTitle || 'Matrix Video';
            const dynModal = document.getElementById('modal-dynamic-video');
            const dynTitle = document.getElementById('dynamic-video-title');
            const dynPlayer = document.getElementById('dynamic-video-player');
            if (dynModal && dynPlayer) {
                dynTitle.textContent = title;
                dynPlayer.src = src;
                dynModal.classList.add('open');
                dynPlayer.play().catch(() => {});
            }
            return;
        }
        const lbTrigger = e.target.closest('[data-lightbox]');
        if (lbTrigger) {
            const src = lbTrigger.dataset.lightbox;
            if (src) {
                openLightboxGallery([src], 0);
            }
        }
    });

    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            closeAllModals();
        } else if (lbModal.classList.contains('open') && currentGalleryList.length > 1) {
            if (e.key === 'ArrowRight') document.getElementById('lb-next').click();
            if (e.key === 'ArrowLeft') document.getElementById('lb-prev').click();
        }
    });

    // Consultation Form Submit Handler
    const form = document.getElementById('consultation-form');
    const feedback = document.getElementById('form-feedback');
    if (form && feedback) {
        form.addEventListener('submit', e => {
            e.preventDefault();
            const name = document.getElementById('lead-name').value;
            feedback.innerHTML = `<strong style="color:#1B8A3D;">Thank you, ${name}! Your free 3D Basement Design Consultation request has been received.</strong>`;
            form.reset();
        });
    }
})();
