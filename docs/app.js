(() => {
  const SLIDES = [
    {
      title: "All-In-One Dashboard",
      url: "Uploader Plus — Dashboard",
      src: "./screenshots/dashboard.svg",
      desc: "See your live download & upload speeds, active tasks, free disk space, and auto-upload status at a single glance.",
      badges: [
        { text: "Live Speeds", cls: "" },
        { text: "Disk Monitor", cls: "badge-emerald" },
        { text: "Dark & Light Mode", cls: "badge-sky" },
      ],
    },
    {
      title: "Fast Download Manager & BitTorrent",
      url: "Uploader Plus — Download Manager",
      src: "./screenshots/download-manager.svg",
      desc: "Download files in up to 32 parallel parts, grab videos from 40+ sites, add magnet/torrent links, or pull cloud files directly to your PC.",
      badges: [
        { text: "32x Multi-Part Speed", cls: "" },
        { text: "Torrents & Video Links", cls: "badge-emerald" },
        { text: "Pause & Resume", cls: "badge-amber" },
      ],
    },
    {
      title: "Auto-Upload Rules & Upload Queue",
      url: "Uploader Plus — Auto Motion",
      src: "./screenshots/upload-automotion.svg",
      desc: "Automatically upload finished downloads to your favorite cloud & video accounts with automatic backup failover and safe local cleanup.",
      badges: [
        { text: "Backup Failover", cls: "" },
        { text: "Auto-Cleanup Guard", cls: "badge-emerald" },
        { text: "Multi-Host Uploads", cls: "badge-sky" },
      ],
    },
    {
      title: "Cloud & Video Accounts Manager",
      url: "Uploader Plus — Host Manager",
      src: "./screenshots/host-manager.svg",
      desc: "Connect multiple accounts across 20 cloud & video services with 1-click browser sign-in, storage quota meters, and link health checks.",
      badges: [
        { text: "20 Supported Hosts", cls: "" },
        { text: "Storage Quotas", cls: "badge-emerald" },
        { text: "1-Click Sign-In", cls: "badge-sky" },
      ],
    },
    {
      title: "Local Files, Cloud Copy & Folder Sync",
      url: "Uploader Plus — Files & Cloud Copy",
      src: "./screenshots/file-explorer.svg",
      desc: "Browse local & cloud folders, copy files or entire folders between clouds, watch folders with Task Runner (Beta), and stream direct URLs straight to cloud.",
      badges: [
        { text: "Cloud-to-Cloud Copy", cls: "" },
        { text: "Folder Sync & Watch", cls: "badge-emerald" },
        { text: "URL → Cloud Stream", cls: "badge-amber" },
      ],
    },
    {
      title: "Easy Settings, Speed Schedules & Updates",
      url: "Uploader Plus — Settings",
      src: "./screenshots/settings-security.svg",
      desc: "Set speed limits & overnight schedules, lock the dashboard with a password, enable Start on PC Boot, and update in one click.",
      badges: [
        { text: "Speed Schedules", cls: "" },
        { text: "1-Click Updates", cls: "badge-emerald" },
        { text: "Password Lock", cls: "badge-sky" },
      ],
    },
  ];

  const HOSTS = [
    { name: "Google Drive", cat: "cloud", auth: "1-Click Sign-In", caps: "Large file uploads, folder browsing, cloud copy & sync" },
    { name: "Microsoft OneDrive", cat: "cloud", auth: "1-Click Sign-In", caps: "Large file uploads, folder browsing, cloud copy & sync" },
    { name: "Dropbox", cat: "cloud", auth: "1-Click Sign-In", caps: "Fast chunked uploads, folder browsing & cloud copy" },
    { name: "pCloud", cat: "cloud", auth: "1-Click Sign-In", caps: "Multi-region cloud storage, folders & direct links" },
    { name: "MEGA", cat: "cloud", auth: "Encrypted Login", caps: "End-to-end encrypted cloud storage & folder browsing" },
    { name: "Proton Drive", cat: "cloud", auth: "Encrypted Login", caps: "Privacy-first encrypted cloud uploads & folders" },
    { name: "PikPak", cat: "cloud", auth: "Account Login", caps: "Fast direct uploads, deduplication & remote browsing" },
    { name: "PikPak Share", cat: "cloud", auth: "Share Link", caps: "Browse & copy public or password-protected PikPak shares" },
    { name: "TeraBox", cat: "cloud", auth: "Account Cookie", caps: "Large cloud uploads & remote folder management" },
    { name: "Cloudflare R2", cat: "s3", auth: "Access Keys", caps: "Fast bucket uploads with zero egress fees" },
    { name: "Amazon S3", cat: "s3", auth: "Access Keys", caps: "Works with AWS S3 and S3-compatible providers" },
    { name: "Storj", cat: "s3", auth: "Access Keys", caps: "Decentralized S3-compatible cloud storage" },
    { name: "Streamtape", cat: "video", auth: "Login + Key", caps: "Direct video uploads, remote folders & embed links" },
    { name: "Doodstream", cat: "video", auth: "API Key", caps: "Direct video uploads, folder manager & watch links" },
    { name: "VOE (voe.sx)", cat: "video", auth: "API Key", caps: "Fast video uploads & remote file management" },
    { name: "LuluStream", cat: "video", auth: "API Key", caps: "Direct & FTP video uploads with folder manager" },
    { name: "MixDrop", cat: "video", auth: "Email + Key", caps: "Direct video uploads & remote folder organization" },
    { name: "FTP / FTPS", cat: "network", auth: "Host + Login", caps: "Upload & browse standard FTP or secure FTPS servers" },
    { name: "Akamai NetStorage", cat: "network", auth: "Key + Secret", caps: "Direct CDN file delivery & storage" },
    { name: "Cloudinary", cat: "network", auth: "API Key", caps: "Image & video media hosting with folder routing" },
  ];

  // --- Mobile Navbar Toggle ---
  const navbar = document.getElementById("navbar");
  const navToggle = document.getElementById("navToggle");
  if (navToggle && navbar) {
    navToggle.addEventListener("click", () => {
      navbar.classList.toggle("mobile-open");
    });
    navbar.querySelectorAll(".nav-links a").forEach((link) => {
      link.addEventListener("click", () => navbar.classList.remove("mobile-open"));
    });
  }

  // --- Showcase Gallery & Lightbox ---
  let activeSlide = 0;
  const showcaseImg = document.getElementById("showcaseImg");
  const showcaseUrl = document.getElementById("showcaseUrl");
  const showcaseTitle = document.getElementById("showcaseTitle");
  const showcaseDesc = document.getElementById("showcaseDesc");
  const showcaseBadges = document.getElementById("showcaseBadges");
  const tabBtns = Array.from(document.querySelectorAll("#showcaseTabs [data-slide]"));
  const thumbBtns = Array.from(document.querySelectorAll("#showcaseThumbs [data-slide]"));

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const gsapLib = typeof window !== "undefined" ? window.gsap : null;
  const scrollTriggerPlugin = typeof window !== "undefined" ? window.ScrollTrigger : null;
  const useGSAP = Boolean(!prefersReducedMotion && gsapLib);
  if (useGSAP) {
    document.documentElement.classList.add("gsap-ready");
    if (scrollTriggerPlugin) {
      gsapLib.registerPlugin(scrollTriggerPlugin);
    }
  }

  function renderSlide(index) {
    const nextIdx = (index + SLIDES.length) % SLIDES.length;
    const changed = nextIdx !== activeSlide;
    activeSlide = nextIdx;
    const s = SLIDES[activeSlide];
    if (showcaseImg) {
      if (changed && useGSAP) {
        gsapLib.to(showcaseImg, {
          opacity: 0.12,
          scale: 0.985,
          duration: 0.14,
          ease: "power2.in",
          onComplete: () => {
            showcaseImg.src = s.src;
            showcaseImg.alt = s.title;
            gsapLib.fromTo(
              showcaseImg,
              { opacity: 0.12, scale: 0.985 },
              { opacity: 1, scale: 1, duration: 0.32, ease: "power3.out", clearProps: "transform,opacity" }
            );
          },
        });
      } else if (changed) {
        showcaseImg.classList.add("is-switching");
        setTimeout(() => {
          showcaseImg.src = s.src;
          showcaseImg.alt = s.title;
          showcaseImg.classList.remove("is-switching");
        }, 120);
      } else {
        showcaseImg.src = s.src;
        showcaseImg.alt = s.title;
      }
    }
    if (showcaseUrl) showcaseUrl.textContent = s.url;
    if (showcaseTitle) showcaseTitle.textContent = s.title;
    if (showcaseDesc) showcaseDesc.textContent = s.desc;
    if (showcaseBadges) {
      showcaseBadges.innerHTML = s.badges
        .map((b) => `<span class="badge ${b.cls}">${b.text}</span>`)
        .join("");
    }
    if (changed && useGSAP && showcaseTitle) {
      gsapLib.fromTo(
        [showcaseTitle, showcaseDesc, showcaseBadges].filter(Boolean),
        { opacity: 0, y: 8 },
        { opacity: 1, y: 0, duration: 0.28, stagger: 0.04, ease: "power2.out", clearProps: "transform,opacity" }
      );
    }
    tabBtns.forEach((btn) => btn.classList.toggle("active", Number(btn.dataset.slide) === activeSlide));
    thumbBtns.forEach((btn) => btn.classList.toggle("active", Number(btn.dataset.slide) === activeSlide));
  }

  tabBtns.forEach((btn) => btn.addEventListener("click", () => renderSlide(Number(btn.dataset.slide))));
  thumbBtns.forEach((btn) => btn.addEventListener("click", () => renderSlide(Number(btn.dataset.slide))));

  // Lightbox
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxTitle = document.getElementById("lightboxTitle");
  let lightboxIndex = 0;

  function openLightbox(idx) {
    lightboxIndex = (idx + SLIDES.length) % SLIDES.length;
    const s = SLIDES[lightboxIndex];
    if (lightboxImg) {
      lightboxImg.src = s.src;
      lightboxImg.alt = s.title;
    }
    if (lightboxTitle) lightboxTitle.textContent = `${s.title} (${lightboxIndex + 1}/${SLIDES.length})`;
    lightbox?.classList.add("open");
    document.body.style.overflow = "hidden";
    if (useGSAP && lightbox) {
      const inner = lightbox.querySelector(".lightbox-inner");
      gsapLib.fromTo(lightbox, { opacity: 0 }, { opacity: 1, duration: 0.2, ease: "power2.out" });
      if (inner) {
        gsapLib.fromTo(
          inner,
          { opacity: 0, y: 18, scale: 0.95 },
          { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: "back.out(1.25)", clearProps: "transform,opacity" }
        );
      }
    }
  }

  function closeLightbox() {
    lightbox?.classList.remove("open");
    document.body.style.overflow = "";
  }

  document.getElementById("showcaseZoomBtn")?.addEventListener("click", () => openLightbox(activeSlide));
  document.getElementById("showcaseViewport")?.addEventListener("click", () => openLightbox(activeSlide));
  document.querySelectorAll("[data-zoom-index]").forEach((el) => {
    el.addEventListener("click", () => openLightbox(Number(el.dataset.zoomIndex || 0)));
  });

  document.getElementById("lightboxPrev")?.addEventListener("click", () => openLightbox(lightboxIndex - 1));
  document.getElementById("lightboxNext")?.addEventListener("click", () => openLightbox(lightboxIndex + 1));
  document.getElementById("lightboxClose")?.addEventListener("click", closeLightbox);
  lightbox?.addEventListener("click", (e) => {
    if (e.target === lightbox) closeLightbox();
  });

  document.addEventListener("keydown", (e) => {
    if (!lightbox?.classList.contains("open")) return;
    if (e.key === "Escape") closeLightbox();
    if (e.key === "ArrowLeft") openLightbox(lightboxIndex - 1);
    if (e.key === "ArrowRight") openLightbox(lightboxIndex + 1);
  });

  // --- 20 Hosts Filterable Grid ---
  const hostsGrid = document.getElementById("hostsGrid");
  const hostFilterBtns = Array.from(document.querySelectorAll("#hostFilterBar [data-host-filter]"));

  function renderHosts(filter = "all") {
    if (!hostsGrid) return;
    const items = filter === "all" ? HOSTS : HOSTS.filter((h) => h.cat === filter);
    hostsGrid.innerHTML = items
      .map(
        (h, idx) => `
      <div class="host-card${useGSAP ? "" : " motion-reveal"}" style="--reveal-delay:${Math.min(idx * 30, 360)}ms">
        <div class="host-top">
          <span class="host-name">${h.name}</span>
          <span class="host-cat">${h.auth}</span>
        </div>
        <div class="host-meta">${h.caps}</div>
      </div>`
      )
      .join("");
    if (useGSAP) {
      gsapLib.fromTo(
        hostsGrid.querySelectorAll(".host-card"),
        { opacity: 0, y: 18, scale: 0.97 },
        {
          opacity: 1,
          y: 0,
          scale: 1,
          duration: 0.36,
          stagger: 0.028,
          ease: "power2.out",
          clearProps: "transform,opacity",
        }
      );
    } else {
      requestAnimationFrame(() => {
        hostsGrid.querySelectorAll(".host-card").forEach((el) => el.classList.add("is-visible"));
      });
    }
  }

  hostFilterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const f = btn.dataset.hostFilter || "all";
      hostFilterBtns.forEach((b) => b.classList.toggle("active", b === btn));
      renderHosts(f);
    });
  });
  renderHosts("all");

  // --- OS Setup Tabs ---
  const setupTabBtns = Array.from(document.querySelectorAll("#setupTabs [data-setup]"));
  const setupPanels = Array.from(document.querySelectorAll("[data-setup-panel]"));

  setupTabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.setup;
      setupTabBtns.forEach((b) => b.classList.toggle("active", b === btn));
      setupPanels.forEach((p) => {
        const active = p.dataset.setupPanel === target;
        p.classList.toggle("active", active);
        if (active && useGSAP) {
          gsapLib.fromTo(
            p,
            { opacity: 0, y: 12 },
            { opacity: 1, y: 0, duration: 0.32, ease: "power2.out", clearProps: "transform,opacity" }
          );
        }
      });
    });
  });

  // --- Copy Code Buttons ---
  document.querySelectorAll(".copy-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const wrap = btn.closest(".code-wrap");
      const code = wrap?.querySelector("pre code")?.textContent || "";
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
        btn.textContent = "Copied ✓";
        btn.classList.add("copied");
        setTimeout(() => {
          btn.textContent = "Copy";
          btn.classList.remove("copied");
        }, 1800);
      } catch (_) {
        btn.textContent = "Failed";
      }
    });
  });

  // --- Docs Live Filter & Active TOC ---
  const docsSearch = document.getElementById("docsSearch");
  const docCards = Array.from(document.querySelectorAll("[data-doc-card]"));
  const docNavLinks = Array.from(document.querySelectorAll("#docsNav a"));

  if (docsSearch) {
    docsSearch.addEventListener("input", () => {
      const q = docsSearch.value.trim().toLowerCase();
      docCards.forEach((card) => {
        const match = !q || card.textContent.toLowerCase().includes(q);
        card.style.display = match ? "" : "none";
      });
    });
  }

  if ("IntersectionObserver" in window && docCards.length > 0) {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((e) => e.isIntersecting);
        if (!visible) return;
        const id = visible.target.id;
        docNavLinks.forEach((a) => {
          a.classList.toggle("active", a.getAttribute("href") === `#${id}`);
        });
      },
      { rootMargin: "-20% 0px -65% 0px" }
    );
    docCards.forEach((c) => observer.observe(c));
  }

  // --- UI Motion: GSAP + ScrollTrigger Choreography (with CSS/IO fallback) ---
  if (useGSAP) {
    // 1. Hero Master Entrance Timeline
    const heroTl = gsapLib.timeline({ defaults: { ease: "power3.out" } });
    heroTl
      .from(".hero .hero-pill", { opacity: 0, y: 18, duration: 0.5 })
      .from(".hero h1", { opacity: 0, y: 24, duration: 0.65 }, "-=0.32")
      .from(".hero .hero-sub", { opacity: 0, y: 18, duration: 0.55 }, "-=0.38")
      .from(".hero .hero-highlight-chip", { opacity: 0, y: 14, scale: 0.96, duration: 0.45, stagger: 0.08, clearProps: "transform,opacity" }, "-=0.3")
      .from(".hero .hero-cta .btn", { opacity: 0, y: 14, duration: 0.45, stagger: 0.07, clearProps: "transform,opacity" }, "-=0.28")
      .from(".hero .metric-card", { opacity: 0, y: 18, scale: 0.97, duration: 0.5, stagger: 0.07, clearProps: "transform,opacity" }, "-=0.25")
      .from(".hero .browser-frame", { opacity: 0, y: 28, scale: 0.985, duration: 0.72, clearProps: "transform,opacity" }, "-=0.35");

    // 2. ScrollTrigger Scrubbed Parallax on Hero Backdrop & Section Reveals
    if (scrollTriggerPlugin) {
      const heroBackdropImg = document.querySelector(".hero-backdrop img");
      if (heroBackdropImg) {
        gsapLib.to(heroBackdropImg, {
          yPercent: 14,
          scale: 1.07,
          ease: "none",
          scrollTrigger: {
            trigger: ".hero",
            start: "top top",
            end: "bottom top",
            scrub: 0.7,
          },
        });
      }

      // Section headers & showcase frame reveals
      gsapLib.utils.toArray(".section-header, #showcase .browser-frame, .showcase-thumbs").forEach((el) => {
        gsapLib.from(el, {
          opacity: 0,
          y: 26,
          duration: 0.65,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: el,
            start: "top 86%",
            once: true,
          },
        });
      });

      // Staggered Feature Cards, Setup Step Boxes & Doc Cards via ScrollTrigger.batch
      [".feature-card", ".step-box", ".doc-card"].forEach((selector) => {
        const nodes = gsapLib.utils.toArray(selector);
        if (nodes.length === 0) return;
        gsapLib.set(nodes, { opacity: 0, y: 24 });
        scrollTriggerPlugin.batch(nodes, {
          start: "top 88%",
          once: true,
          onEnter: (batch) => {
            gsapLib.to(batch, {
              opacity: 1,
              y: 0,
              duration: 0.58,
              stagger: 0.065,
              ease: "power3.out",
              clearProps: "transform,opacity",
            });
          },
        });
      });
    }
  } else if (!prefersReducedMotion) {
    const revealSelectors = [
      ".section-header",
      "#showcase .browser-frame",
      ".showcase-thumbs",
      ".feature-card",
      ".step-box",
      ".doc-card",
    ];
    const revealTargets = Array.from(document.querySelectorAll(revealSelectors.join(",")));

    revealTargets.forEach((el) => {
      el.classList.add("motion-reveal");
      const parent = el.parentElement;
      if (parent && (el.classList.contains("feature-card") || el.classList.contains("step-box"))) {
        const siblings = Array.from(parent.children);
        const idx = siblings.indexOf(el);
        if (idx >= 0) {
          el.style.setProperty("--reveal-delay", `${Math.min(idx * 55, 330)}ms`);
        }
      }
    });

    if ("IntersectionObserver" in window && revealTargets.length > 0) {
      const revealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              revealObserver.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08, rootMargin: "0px 0px -40px 0px" }
      );
      revealTargets.forEach((el) => revealObserver.observe(el));
    } else {
      revealTargets.forEach((el) => el.classList.add("is-visible"));
    }

    const heroBackdropImg = document.querySelector(".hero-backdrop img");
    if (heroBackdropImg) {
      let ticking = false;
      const updateParallax = () => {
        ticking = false;
        const y = Math.min(window.scrollY || 0, 700);
        heroBackdropImg.style.setProperty("--hero-parallax", `${(y * 0.14).toFixed(1)}px`);
      };
      window.addEventListener(
        "scroll",
        () => {
          if (!ticking) {
            ticking = true;
            requestAnimationFrame(updateParallax);
          }
        },
        { passive: true }
      );
    }
  }
})();
