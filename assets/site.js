"use strict";

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const motion = window.gsap;
const scrollMotion = window.ScrollTrigger;

function setIcon(container, id) {
  $("use", container).setAttribute("href", "#i-" + id);
}

const menu = $(".site-nav");
const menuToggle = $(".menu-toggle");
const menuGroups = $$(".nav-group", menu);
const desktopNavigation = matchMedia("(min-width: 921px)");

const experienceCarousel = $(".experience-cards");
if (window.Swiper && experienceCarousel) {
  const carouselPanel = $(".experience-carousel");
  const carouselControls = $(".experience-carousel-controls");
  const gauge = $(".experience-gauge-track", carouselControls);
  const gaugeCount = $(".experience-gauge-count", carouselControls);
  let pinnedCarousel;
  let scrollUpdating = false;
  carouselControls.hidden = false;
  const swiper = new window.Swiper(experienceCarousel, {
    slidesPerView: 1.16,
    spaceBetween: 13,
    grabCursor: true,
    speed: reducedMotion.matches ? 0 : 470,
    breakpoints: {
      640: { slidesPerView: 2.12, spaceBetween: 16 },
      1040: { slidesPerView: 3, spaceBetween: 20 }
    },
    navigation: {
      prevEl: $(".experience-prev", carouselControls),
      nextEl: $(".experience-next", carouselControls),
      addIcons: false
    },
    a11y: {
      prevSlideMessage: "이전 로봇",
      nextSlideMessage: "다음 로봇",
      firstSlideMessage: "첫 번째 로봇입니다",
      lastSlideMessage: "마지막 로봇입니다",
      slideLabelMessage: "{{index}} / {{slidesLength}}"
    }
  });

  function showSlideProgress() {
    const total = swiper.snapGrid.length;
    const current = swiper.snapIndex + 1;
    gauge.setAttribute("aria-valuemax", total);
    gauge.setAttribute("aria-valuenow", current);
    gauge.style.setProperty("--slide-progress", current / total);
    gaugeCount.textContent = String(current).padStart(2, "0") + " / " + String(total).padStart(2, "0");
  }

  swiper.on("snapIndexChange", () => {
    showSlideProgress();
    if (scrollUpdating || !pinnedCarousel?.isActive || swiper.snapGrid.length < 2) return;
    const { start, end } = pinnedCarousel;
    const position = start + (end - start) * swiper.snapIndex / (swiper.snapGrid.length - 1);
    window.scrollTo({ top: Math.min(end - 1, Math.max(start + 1, position)), behavior: "instant" });
  });
  swiper.on("snapGridLengthChange", showSlideProgress);
  const slideMotion = matchMedia("(prefers-reduced-motion: reduce)");
  slideMotion.addEventListener("change", () => { swiper.params.speed = slideMotion.matches ? 0 : 470; });
  showSlideProgress();

  if (motion && scrollMotion) {
    motion.registerPlugin(scrollMotion);
    motion.matchMedia().add("(min-height: 560px) and (prefers-reduced-motion: no-preference)", () => {
      pinnedCarousel = scrollMotion.create({
        trigger: carouselPanel,
        pin: true,
        start: () => "top top+=" + ($(".site-header").offsetHeight + 14),
        end: () => "+=" + Math.max(1, swiper.snapGrid.length - 1) * Math.min(245, innerHeight * .36),
        invalidateOnRefresh: true,
        onUpdate: ({ progress }) => {
          const index = Math.round(progress * (swiper.snapGrid.length - 1));
          if (index === swiper.snapIndex) return;
          scrollUpdating = true;
          swiper.slideTo(index);
          scrollUpdating = false;
        }
      });
      return () => { pinnedCarousel = null; };
    });
  }
}

function setMenu(open) {
  menu.classList.toggle("is-open", open);
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "메뉴 닫기" : "메뉴 열기");
  setIcon(menuToggle, open ? "close" : "menu");
  if (!open) menuGroups.forEach((group) => { group.open = false; });
}

menuToggle.addEventListener("click", () => setMenu(!menu.classList.contains("is-open")));
menuGroups.forEach((group) => {
  let closeTimer;

  group.addEventListener("pointerenter", (event) => {
    if (!desktopNavigation.matches || event.pointerType !== "mouse") return;
    clearTimeout(closeTimer);
    group.open = true;
  });

  group.addEventListener("pointerleave", (event) => {
    if (!desktopNavigation.matches || event.pointerType !== "mouse") return;
    closeTimer = setTimeout(() => {
      if (desktopNavigation.matches && !group.matches(":hover") && !$(":focus-visible", group)) group.open = false;
    }, 150);
  });

  $("summary", group).addEventListener("click", (event) => {
    if (desktopNavigation.matches && event.pointerType === "mouse" && group.open) event.preventDefault();
  });
});
menu.addEventListener("click", (event) => {
  if (event.target.closest("a")) setMenu(false);
});
document.addEventListener("focusin", (event) => {
  if (!event.target.closest(".site-header")) setMenu(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  const openGroup = $(".nav-group[open]", menu);
  if (openGroup) {
    event.preventDefault();
    openGroup.open = false;
    $("summary", openGroup).focus();
  } else if (menu.classList.contains("is-open")) {
    event.preventDefault();
    setMenu(false);
    menuToggle.focus();
  }
});
document.addEventListener("click", (event) => {
  if (!event.target.closest(".site-header")) setMenu(false);

  const link = event.target.closest('a[href^="#"]:not(.skip-link)');
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.shiftKey || event.altKey || reducedMotion.matches) return;

  const destination = document.getElementById(link.hash.slice(1));
  if (!destination) return;
  event.preventDefault();
  if (location.hash !== link.hash) history.pushState(null, "", link.hash);
  if (!destination.hasAttribute("tabindex")) destination.tabIndex = -1;
  destination.focus({ preventScroll: true });
  destination.scrollIntoView({ behavior: "smooth" });
});
desktopNavigation.addEventListener("change", () => setMenu(false));

$$("[data-tab-list]").forEach((list) => {
  const tabs = $$('[role="tab"]', list);
  const panels = tabs.map((tab) => document.getElementById(tab.getAttribute("aria-controls")));

  function selectTab(selected) {
    tabs.forEach((tab, index) => {
      const active = index === selected;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      panels[index].hidden = !active;
    });
  }

  tabs.forEach((tab, index) => tab.addEventListener("click", () => selectTab(index)));
  list.addEventListener("keydown", (event) => {
    const current = tabs.indexOf(document.activeElement);
    const destinations = {
      ArrowLeft: (current - 1 + tabs.length) % tabs.length,
      ArrowRight: (current + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1
    };
    if (current < 0 || !Object.hasOwn(destinations, event.key)) return;
    event.preventDefault();
    const selected = destinations[event.key];
    selectTab(selected);
    tabs[selected].focus();
  });
});

const hero = $(".hero");
const heroTabGroup = $(".hero-tabs");
const heroTabs = $$(".hero-tab", heroTabGroup);
const heroPanels = $$("[data-slide-panel]");
const heroImages = $$(".hero-image");
const pauseButton = $(".hero-pause");
const slideDuration = 3000;
const imageAnimations = [];
let activeSlide = 0;
let carouselTimer;
let heroIntro = [];
let slideProgress;
let heroVisible = true;
let pointerInTabs = false;
let autoplay = !reducedMotion.matches;

function playHeroIntro() {
  if (reducedMotion.matches) return;

  imageAnimations[activeSlide]?.cancel();
  imageAnimations[activeSlide] = heroImages[activeSlide].animate(
    [{ transform: "scale(1.01)" }, { transform: "scale(1.1)" }],
    { duration: slideDuration, fill: "forwards" }
  );

  const panel = heroPanels[activeSlide];
  heroIntro.forEach((animation) => animation.cancel());
  heroIntro = [
    ...$$(".line-mask > span", panel).map((line, index) => line.animate(
      [{ transform: "translateY(117%)" }, { transform: "translateY(0)" }],
      { duration: 560, delay: index * 70, easing: "cubic-bezier(.2,.7,.25,1)", fill: "backwards" }
    )),
    ...$$(".hero-eyebrow, .hero-description, .button", panel).map((element, index) => element.animate(
      [{ transform: "translateY(12px)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }],
      { duration: 410, delay: 100 + index * 65, easing: "ease-out", fill: "backwards" }
    ))
  ];
}

function scheduleSlide() {
  clearTimeout(carouselTimer);
  slideProgress?.cancel();
  const focus = document.activeElement;
  const keyboardFocus = hero.contains(focus) && focus !== pauseButton && focus.matches(":focus-visible");
  if (!autoplay || !heroVisible || pointerInTabs || document.hidden || keyboardFocus) return;

  if (!reducedMotion.matches) {
    slideProgress = $(".hero-tab-progress", heroTabs[activeSlide]).animate(
      [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
      { duration: slideDuration, fill: "forwards" }
    );
  }
  carouselTimer = setTimeout(() => selectSlide((activeSlide + 1) % heroPanels.length), slideDuration);
}

function selectSlide(nextSlide) {
  if (nextSlide !== activeSlide) {
    activeSlide = nextSlide;
    heroPanels.forEach((panel, index) => {
      const selected = index === activeSlide;
      panel.hidden = !selected;
      heroImages[index].classList.toggle("is-active", selected);
      if (selected) heroTabs[index].setAttribute("aria-current", "true");
      else heroTabs[index].removeAttribute("aria-current");
    });
    playHeroIntro();
  }
  scheduleSlide();
}

function updatePauseButton() {
  pauseButton.setAttribute("aria-label", autoplay ? "슬라이드 자동 재생 일시정지" : "슬라이드 자동 재생 시작");
  setIcon(pauseButton, autoplay ? "pause" : "play");
  scheduleSlide();
}

heroTabs.forEach((tab, index) => tab.addEventListener("click", () => selectSlide(index)));
heroTabGroup.addEventListener("keydown", (event) => {
  const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!direction) return;
  event.preventDefault();
  const next = (heroTabs.indexOf(document.activeElement) + direction + heroTabs.length) % heroTabs.length;
  heroTabs[next].focus();
  selectSlide(next);
});
pauseButton.addEventListener("click", () => {
  autoplay = !autoplay;
  updatePauseButton();
});
heroTabGroup.addEventListener("pointerenter", (event) => {
  if (event.pointerType !== "mouse") return;
  pointerInTabs = true;
  scheduleSlide();
});
heroTabGroup.addEventListener("pointerleave", () => {
  pointerInTabs = false;
  scheduleSlide();
});
hero.addEventListener("focusin", scheduleSlide);
hero.addEventListener("focusout", () => requestAnimationFrame(scheduleSlide));
document.addEventListener("visibilitychange", scheduleSlide);
reducedMotion.addEventListener("change", () => {
  if (reducedMotion.matches) {
    autoplay = false;
    heroIntro.forEach((animation) => animation.cancel());
    imageAnimations.forEach((animation) => animation.cancel());
  }
  updatePauseButton();
});
new IntersectionObserver(([entry]) => {
  heroVisible = entry.intersectionRatio >= .25;
  scheduleSlide();
}, { threshold: .25 }).observe(hero);
updatePauseButton();
playHeroIntro();

const filterButtons = $$(".filters button");
const robotCards = $$(".robotics .product-card");
let filterAnimation;
filterButtons.forEach((button) => button.addEventListener("click", () => {
  const filter = button.dataset.filter;
  if (button.getAttribute("aria-pressed") === "true") return;
  filterButtons.forEach((filterButton) => filterButton.setAttribute("aria-pressed", String(filterButton === button)));
  filterAnimation?.progress(1).kill();
  const selectedCards = robotCards.filter((card) => {
    const matches = filter === "all" || card.dataset.category.split(" ").includes(filter);
    card.hidden = !matches;
    return matches;
  });
  $("#product-count").textContent = String(selectedCards.length).padStart(2, "0");
  if (motion && !reducedMotion.matches) {
    filterAnimation = motion.fromTo($$(".card-trigger", $(".robotics")).filter((card) => !card.parentElement.hidden),
      { opacity: .34, y: 12 }, { opacity: 1, y: 0, duration: .38, stagger: .05, clearProps: "transform,opacity" });
  }
  scrollMotion?.refresh();
}));

const productDetails = {
  h1: {
    description: "사람이 사용하는 공간에서 물체를 집거나 옮기는 작업을 수행하도록 설계한 이족보행 로봇입니다. 관절 제어와 양팔 조작을 결합해 작업 위치와 물체의 형태 변화에 대응합니다.",
    applications: ["공정 보조", "자재 분류", "양팔 조작 연구"]
  },
  q4: {
    description: "계단, 경사로, 고르지 않은 지면에서 센서를 운반하는 사족보행 로봇입니다. 지정한 경로를 따라 이동하며 카메라와 센서로 설비 상태를 기록합니다.",
    applications: ["산업시설 순회", "설비 상태 기록", "비정형 지형 탐사"]
  },
  c6: {
    description: "반복 조립, 부품 이송, 비전 검사를 위해 6축 관절로 공구의 위치와 자세를 조정하는 로봇 팔입니다. 공정에 따라 그리퍼와 검사 장비를 교체할 수 있습니다.",
    applications: ["픽앤플레이스", "정밀 조립", "비전 검사"]
  },
  m1: {
    description: "창고와 공장 사이에서 자재를 이송하는 자율이동로봇입니다. 주변 장애물을 감지하면서 지정된 인수·인계 지점 사이를 이동합니다.",
    applications: ["라인 간 운반", "창고 피킹 지원", "공정 물류"]
  },
  a4: {
    description: "지상에서 확인하기 어려운 시설의 이미지와 센서 데이터를 수집하는 산업용 드론입니다. 점검 경로와 관찰 지점을 기준으로 시설 상태 기록을 지원합니다.",
    applications: ["건물 외벽 점검", "플랜트 고소 설비", "부지 관측"]
  },
  t2: {
    description: "사람이 접근하기 어려운 통로와 설비 내부를 조사하는 소형 궤도형 로버입니다. 카메라와 센서 마스트에서 보내는 정보를 바탕으로 상황을 원격에서 확인할 수 있습니다.",
    applications: ["협소 구역 점검", "설비 하부 관측", "원격 시설 점검"]
  },
  private: {
    description: "사내 문서와 지식 시스템을 연결해 검색 결과와 답변의 근거를 함께 제공합니다. 문서 접근 권한과 기업의 데이터 운영 환경에 맞춰 구축할 수 있습니다.",
    applications: ["사내 규정 검색", "기술 문서 탐색", "온보딩 지원"]
  },
  chatbot: {
    description: "고객과 직원의 반복 문의를 대화로 처리하는 AI 서비스입니다. 관리자가 승인한 지식으로 답변하고, 추가 확인이 필요한 요청을 담당자에게 전달하는 흐름을 설계할 수 있습니다.",
    applications: ["고객 지원", "사내 헬프데스크", "상담 분류"]
  },
  crawler: {
    description: "공개되거나 수집 권한이 확보된 데이터 소스에서 정보를 주기적으로 수집하고 구조화합니다. 중복을 정리하고 변경 내역을 추적해 분석과 사내 검색에 활용할 수 있습니다.",
    applications: ["콘텐츠 변경 추적", "카탈로그 갱신", "데이터 파이프라인"]
  }
};

const productDialog = $("#product-dialog");
const productExperience = $("#product-experience");
const robotExperiences = { h1: "humanoid", q4: "dog", c6: "arm", m1: "amr", a4: "drone", t2: "rover" };
const inquiryDialog = $("#inquiry-dialog");
const inquiryForm = $("#inquiry-form");
let selectedProduct = "";

function openInquiry(product = "") {
  inquiryForm.elements.area.value = product;
  $(".inquiry-status").textContent = "";
  inquiryDialog.showModal();
}

$$("[data-product]").forEach((trigger) => trigger.addEventListener("click", () => {
  selectedProduct = trigger.dataset.product;
  const product = productDetails[selectedProduct];
  const image = $(".card-image img", trigger);
  const dialogImage = $(".dialog-image", productDialog);
  dialogImage.src = image.src;
  dialogImage.alt = image.alt;
  $(".dialog-code", productDialog).textContent = $(".card-code", trigger).textContent;
  $("#product-dialog-title").textContent = $(".card-copy strong", trigger).textContent;
  $(".dialog-description", productDialog).textContent = product.description;
  const robotExperience = robotExperiences[trigger.dataset.product];
  productExperience.hidden = !robotExperience;
  if (robotExperience) productExperience.href = "./experience.html?robot=" + robotExperience;
  $(".dialog-applications", productDialog).replaceChildren(...product.applications.map((application) => {
    const tag = document.createElement("li");
    tag.textContent = application;
    return tag;
  }));
  productDialog.showModal();
}));

$$("[data-close-dialog]").forEach((button) => button.addEventListener("click", () => button.closest("dialog").close()));
$$("dialog").forEach((dialog) => dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close();
}));
const inquirySource=new URLSearchParams(location.search).get('inquiry')
const experienced=Object.keys(robotExperiences).find(key=>robotExperiences[key]===inquirySource)
$("[data-open-inquiry]").addEventListener("click", () => openInquiry(experienced))
if(inquirySource)openInquiry(experienced)
$("[data-product-inquiry]").addEventListener("click", () => {
  productDialog.close();
  openInquiry(selectedProduct);
});
inquiryForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const { area, organization, details } = inquiryForm.elements;
  const emptyField = [organization, details].find((field) => !field.value.trim());
  if (emptyField) {
    emptyField.value = "";
    emptyField.reportValidity();
    return;
  }
  fetch('/api/inquiry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ area: area.selectedOptions[0].textContent, organization: organization.value.trim(), details: details.value.trim() }) }).then((r) => { if (r.ok) $('.inquiry-status').textContent = '문의가 접수되었습니다.'; }).catch(() => {});
  const output = [
    "NEXA ROBOTICS 프로젝트 문의서",
    "",
    "프로젝트 분야  " + area.selectedOptions[0].textContent,
    "회사 또는 팀  " + organization.value.trim(),
    "",
    "자동화할 작업과 현장 조건",
    details.value.trim()
  ].join("\r\n");
  const file = URL.createObjectURL(new Blob(["\uFEFF", output], { type: "text/plain;charset=utf-8" }));
  const download = document.createElement("a");
  download.href = file;
  download.download = "NEXA-ROBOTICS-프로젝트-문의서.txt";
  document.body.append(download);
  download.click();
  download.remove();
  setTimeout(() => URL.revokeObjectURL(file), 2000);
  $(".inquiry-status").textContent = "문의서 파일의 다운로드를 시작했습니다.";
});

const progressBar = $(".reading-progress");
const header = $(".site-header");
const quickTop = $(".quick-top");
const navLinks = $$('a[href^="#"]', menu);
const navSections = $$("main section[id]").filter((section) => navLinks.some((link) => link.hash === "#" + section.id));
let scrollFrame;

function updateScrollUI() {
  scrollFrame = undefined;
  const scrollable = document.documentElement.scrollHeight - innerHeight;
  progressBar.style.transform = "scaleX(" + (scrollable > 0 ? scrollY / scrollable : 0) + ")";
  quickTop.classList.toggle("is-visible", scrollY > innerHeight * .65);
  const marker = header.offsetHeight + innerHeight * .22;
  const active = navSections.findLast((section) => section.getBoundingClientRect().top <= marker);
  navLinks.forEach((link) => {
    if (active && link.hash === "#" + active.id) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}

function requestScrollUI() {
  if (scrollFrame === undefined) scrollFrame = requestAnimationFrame(updateScrollUI);
}

addEventListener("scroll", requestScrollUI, { passive: true });
addEventListener("resize", requestScrollUI);
requestScrollUI();

if (motion && scrollMotion) {
  motion.registerPlugin(scrollMotion);
  scrollMotion.addEventListener("refresh", requestScrollUI);

  const media = motion.matchMedia();
  media.add("(prefers-reduced-motion: no-preference)", () => {
    $$("[data-reveal]").forEach((element) => motion.from(element, {
      y: 28, opacity: 0, duration: .82, ease: "power3.out",
      scrollTrigger: { trigger: element, start: "top 92%", once: true }
    }));

    $$(".catalog-grid").forEach((grid) => $$(".card-image", grid).forEach((image, index) => motion.from(image, {
      y: 32, scale: .96, opacity: .6, duration: .69, delay: (index % 3) * .07, ease: "power2.out",
      scrollTrigger: { trigger: image.parentElement, start: "top 91%", once: true }
    })));

    motion.to(".hero-visual", {
      yPercent: 14, ease: "none",
      scrollTrigger: { trigger: hero, start: "top top+=60", end: "bottom top", scrub: .55 }
    });

    $$(".approach-panel").forEach((panel) => {
      motion.timeline({
        defaults: { ease: "none" },
        scrollTrigger: { trigger: panel, start: "top 95%", end: "top 39%", scrub: .43 }
      })
        .fromTo($(".approach-image", panel), { scale: .88, y: 58, opacity: .45 }, { scale: 1, y: 0, opacity: 1, duration: 1 })
        .fromTo($(".approach-caption", panel), { y: 25, opacity: .4 }, { y: 0, opacity: 1, duration: .55 }, .45);
    });

    motion.fromTo(".process-steps", { "--process-progress": 0 }, {
      "--process-progress": 1, ease: "none",
      scrollTrigger: { trigger: ".process-steps", start: "top 80%", end: "bottom 56%", scrub: .5 }
    });

    motion.fromTo(".contact-visual img", { scale: 1.12, yPercent: -3 }, {
      scale: 1.03, yPercent: 2, ease: "none",
      scrollTrigger: { trigger: ".contact", start: "top bottom", end: "bottom bottom", scrub: .55 }
    });
    motion.fromTo(".about-visual img", { scale: 1 }, {
      scale: 1.1, ease: "none",
      scrollTrigger: { trigger: ".about-visual", start: "top bottom", end: "bottom 42%", scrub: .5 }
    });
  });

  media.add({
    desktop: "(min-width: 721px)",
    mobile: "(max-width: 720px)",
    animate: "(prefers-reduced-motion: no-preference)"
  }, ({ conditions }) => {
    if (!conditions.animate) return;
    const technology = $(".technology");
    const stage = $(".technology-stage", technology);
    technology.classList.toggle("has-sticky-stage", conditions.desktop);
    const initialCrop = conditions.desktop ? "inset(17% 9% 17% 45%)" : "inset(8% 15% 48% 15%)";
    const trigger = conditions.desktop
      ? {
        trigger: technology, start: () => "top top+=" + header.offsetHeight,
        end: () => "+=" + (technology.offsetHeight - stage.offsetHeight), scrub: .55
      }
      : { trigger: technology, start: "top 92%", end: "top 19%", scrub: .55 };

    motion.timeline({
      defaults: { ease: "none" },
      scrollTrigger: trigger
    })
      .fromTo(".tech-visual", { clipPath: initialCrop }, { clipPath: "inset(0% 0% 0% 0%)" }, 0)
      .fromTo(".tech-visual img", { scale: 1 }, { scale: 1.08 }, 0)
      .fromTo(".tech-content", { scale: .76, y: 35, opacity: .68, transformOrigin: "left center" },
        { scale: 1, y: 0, opacity: 1 }, 0);

    return () => technology.classList.remove("has-sticky-stage");
  });

  scrollMotion.sort();
  document.fonts.ready.then(() => scrollMotion.refresh());
}
