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

function setMenu(open) {
  menu.classList.toggle("is-open", open);
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "메뉴 닫기" : "메뉴 열기");
  setIcon(menuToggle, open ? "close" : "menu");
}

menuToggle.addEventListener("click", () => setMenu(!menu.classList.contains("is-open")));
menu.addEventListener("click", (event) => {
  if (event.target.closest("a")) setMenu(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menu.classList.contains("is-open")) {
    setMenu(false);
    menuToggle.focus();
  }
});
document.addEventListener("click", (event) => {
  if (!event.target.closest(".site-header")) setMenu(false);
});
matchMedia("(max-width: 720px)").addEventListener("change", () => setMenu(false));

const hero = $(".hero");
const heroTabs = $$(".hero-tab");
const heroPanels = $$("[data-slide-panel]");
const heroImages = $$(".hero-image");
const pauseButton = $(".hero-pause");
let activeSlide = 0;
let carouselTimer;
let heroIntro;
let heroVisible = true;
let pointerInHero = false;
let autoplay = !reducedMotion.matches;

function playHeroIntro(panel) {
  if (!motion || reducedMotion.matches) return;

  heroIntro?.progress(1).kill();
  heroIntro = motion.timeline({ defaults: { ease: "power3.out", clearProps: "transform,opacity" } });
  heroIntro
    .from($$(".line-mask > span", panel), { yPercent: 117, duration: .85, stagger: .11 })
    .from($$(".hero-eyebrow, .hero-description, .button", panel), { y: 14, opacity: 0, duration: .61, stagger: .09 }, .13);
}

function scheduleSlide() {
  clearTimeout(carouselTimer);
  if (!autoplay || !heroVisible || pointerInHero || document.hidden || hero.contains(document.activeElement)) return;
  carouselTimer = setTimeout(() => selectSlide((activeSlide + 1) % heroPanels.length), 8500);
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
    playHeroIntro(heroPanels[activeSlide]);
  }
  scheduleSlide();
}

function updatePauseButton() {
  pauseButton.setAttribute("aria-label", autoplay ? "슬라이드 자동 재생 일시정지" : "슬라이드 자동 재생 시작");
  setIcon(pauseButton, autoplay ? "pause" : "play");
  scheduleSlide();
}

heroTabs.forEach((tab, index) => tab.addEventListener("click", () => selectSlide(index)));
$(".hero-tabs").addEventListener("keydown", (event) => {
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
hero.addEventListener("pointerenter", (event) => {
  if (event.pointerType === "mouse") pointerInHero = true;
  scheduleSlide();
});
hero.addEventListener("pointerleave", () => {
  pointerInHero = false;
  scheduleSlide();
});
hero.addEventListener("focusin", scheduleSlide);
hero.addEventListener("focusout", () => requestAnimationFrame(scheduleSlide));
document.addEventListener("visibilitychange", scheduleSlide);
reducedMotion.addEventListener("change", () => {
  if (reducedMotion.matches) {
    autoplay = false;
    heroIntro?.progress(1).kill();
  }
  updatePauseButton();
});
new IntersectionObserver(([entry]) => {
  heroVisible = entry.isIntersecting;
  scheduleSlide();
}, { threshold: .25 }).observe(hero);
updatePauseButton();
playHeroIntro(heroPanels[0]);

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
$("[data-open-inquiry]").addEventListener("click", () => openInquiry());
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
const navLinks = $$('a[href^="#"]', menu);
const navSections = $$("main section[id]").filter((section) => navLinks.some((link) => link.hash === "#" + section.id));
let scrollFrame;

function updateScrollUI() {
  scrollFrame = undefined;
  const scrollable = document.documentElement.scrollHeight - innerHeight;
  progressBar.style.transform = "scaleX(" + (scrollable > 0 ? scrollY / scrollable : 0) + ")";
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

    $$(".catalog-grid").forEach((grid) => motion.from($$(".card-image", grid), {
      y: 16, opacity: .42, duration: .7, stagger: .075, ease: "power2.out",
      scrollTrigger: { trigger: grid, start: "top 88%", once: true }
    }));

    motion.to(".hero-visual", {
      yPercent: 14, ease: "none",
      scrollTrigger: { trigger: hero, start: "top top+=60", end: "bottom top", scrub: .55 }
    });
    motion.fromTo(".tech-visual img", { scale: 1.13, yPercent: -4 }, {
      scale: 1.05, yPercent: 4, ease: "none",
      scrollTrigger: { trigger: ".technology", start: "top bottom", end: "bottom top", scrub: .65 }
    });
    motion.fromTo(".contact-visual img", { scale: 1.12, yPercent: -3 }, {
      scale: 1.03, yPercent: 2, ease: "none",
      scrollTrigger: { trigger: ".contact", start: "top bottom", end: "bottom bottom", scrub: .55 }
    });
  });

  media.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
    const approach = $(".approach");
    const viewport = $(".approach-viewport");
    const track = $(".approach-grid");
    approach.classList.add("is-horizontal");

    motion.fromTo(".tech-visual", { clipPath: "inset(9% 5% 9% 5%)" }, {
      clipPath: "inset(0% 0% 0% 0%)", ease: "none",
      scrollTrigger: { trigger: ".technology", start: "top 85%", end: "top 22%", scrub: .6 }
    });
    motion.to(track, {
      x: () => viewport.clientWidth - track.scrollWidth,
      ease: "none",
      scrollTrigger: {
        trigger: approach, start: () => "top top+=" + header.offsetHeight, end: () => "+=" + Math.max(310, track.scrollWidth - viewport.clientWidth),
        pin: true, scrub: .6, invalidateOnRefresh: true
      }
    });
    motion.fromTo(".about-visual img", { scale: 1.15 }, {
      scale: 1, ease: "none",
      scrollTrigger: { trigger: ".about-visual", start: "top bottom", end: "bottom 42%", scrub: .5 }
    });

    return () => approach.classList.remove("is-horizontal");
  });

  document.fonts.ready.then(() => scrollMotion.refresh());
}
