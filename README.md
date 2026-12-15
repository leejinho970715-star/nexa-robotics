# NEXA ROBOTICS

피지컬 AI와 기업용 소프트웨어 AI를 소개하는 한국어 웹사이트입니다.

- [공개 웹사이트](https://leejinho970715-star.github.io/nexa-robotics/)
- [모션 레퍼런스](https://www.hanwhaocean.com/)

별도 빌드 과정 없이 `index.html`과 `assets/`를 제공하는 정적 사이트입니다. GitHub Pages는 `main` 브랜치의 루트를 배포합니다. 로컬에서는 저장소 루트를 정적 HTTP 서버로 제공하면 됩니다.

- `index.html`은 화면 구성과 소셜 메타데이터를 담고 있습니다.
- `assets/site.css`와 `assets/site.js`는 반응형 레이아웃, 제품 필터, 상세 모달, 문의서 다운로드, 3초 간격 메인 슬라이드를 담당합니다. GSAP ScrollTrigger는 기술 섹션의 확대와 인식·판단·제어 장면의 순차 등장을 스크롤에 연결합니다.
- `assets/img/`에는 제품 및 서비스 렌더, 배경, 로고, 파비콘, 공유 이미지가 있습니다.
- `assets/vendor/`에는 Pretendard Variable 1.3.9와 GSAP 3.13.0이 있습니다. Pretendard의 SIL OFL 전문은 함께 제공하며, GSAP 라이선스 링크는 배포 파일 상단에서 확인할 수 있습니다.

프로젝트 문의서는 작성자의 브라우저에서 텍스트 파일로 생성됩니다. 제품명, 적용 분야와 이미지는 사이트를 위한 콘셉트입니다.

## 이미지 제작

제품과 서비스 렌더 및 배경은 내장 ImageGen으로 제작해 WebP로 최적화했습니다. 로고와 파비콘은 벡터로 만들었고, 공유 이미지는 홈페이지의 휴머노이드 렌더와 워드마크를 사용해 구성했습니다.

<details>
<summary>ImageGen 프롬프트</summary>

- `hero.webp` · Use case: product-mockup. Cinematic ultra-wide 16:9 website hero photo for NEXA ROBOTICS, premium commercial CGI indistinguishable from product photography. A plausible state-of-the-art industrial humanoid robot, satin off-white aluminum protective plates over intricate matte graphite actuator assemblies, one thin horizontal amber eye-slit in a sleek black visor, small amber accents. Upper torso and both shoulders, dominating the RIGHT 55% of the image, low-angle three-quarter front portrait, robot looking slightly left of camera. LEFT 43% is clean, softly lit cool-gray brutalist laboratory wall with soft reflections and atmospheric perspective, no objects there, for overlaid white title and an amber button. Tall cleanroom window light from right, diagonal sunbeams, silvery palette, defined dark details, grounded near-future engineering, no humans, no writing, no text, no branding. Sophisticated contemporary Asian industrial design campaign, precise real joints, realistic cinematic visual depth. Frame generously above robot head.

- `humanoid.webp` · Use case: product-mockup. Landscape 4:3 card for robotics catalog, photoreal 3D render. A premium industrial biped humanoid, full body within frame, facing camera 3/4, off-white enamel and aluminum, graphite servo actuators and black face visor with a thin amber eye-slit. Armored gently rounded engineering form, practical proportions, grounded feet and realistic grasping hands. Clean warm gray seamless studio, soft volumetric shadows, muted palette, contemporary Korean industrial design catalog. Centered pose with breathing room, slight low camera, no props, no words.

- `quadruped.webp` · Use case: product-mockup. Landscape 4:3 card, photoreal 3D catalog render of a commercially plausible industrial quadruped robot for factory inspection, full robot facing left 3/4, cream white shell and graphite lower legs, articulated actuated joints, stereo cameras and thin orange accents, realistic detailed materials. A premium warm pale gray cyclorama studio, soft shadows, desaturated industrial aesthetic. Centered with room around edges, no humans, no text, no branding.

- `arm.webp` · Use case: product-mockup. Landscape 4:3 card, photoreal product visualization of a standalone precise six-axis collaborative industrial robot arm, cream white rounded aluminum motor housings, dark graphite joint couplings with restrained amber hardware highlights, well engineered compact black two-finger gripper angled down. Elbow elevated, front three quarter composition on a low industrial mounting pedestal. Soft neutral gray daylight studio with tangible shadows, clean art direction, whole arm in frame, no text, no logos.

- `amr.webp` · Use case: product-mockup. Landscape 4:3 card of a photoreal 3D autonomous mobile warehouse robot with silver-white and graphite low rectangular industrial platform and one neutral cargo bin above, orange edge safety lights and believable sensors at corners. Centered, side three-quarter view on soft warm gray studio floor against seamless background, premium Korean industrial catalog lighting, no people, writing, brands, labels, or other objects.

- `drone.webp` · Use case: product-mockup. Landscape 4:3 catalog card, photoreal CGI industrial inspection quadcopter with a white and charcoal compact central shell, orange rotor tips, practical carbon fiber booms, four black propellers with realistic geometry and a gimballed camera. Full craft airborne in simple warm-light-gray studio with broad faint soft shadow below; whole robot centered with ample margins. Plausible infrastructure monitoring hardware. No text or branding.

- `inspection.webp` · Use case: product-mockup. Landscape 4:3 photoreal 3D catalog shot of a compact industrial facility inspection rover, low cream-and-charcoal body, two thick rubber caterpillar tracks, a short sensor mast with thermal camera and lidar housing, amber safety band. Vehicle centered in subtle gray photography studio with diffuse grounded shadows. High-fidelity realistic mechanical geometry, clean industrial art direction. No weapons, no text or brands.

- `enterprise.webp` · Use case: product-mockup. Landscape 4:3 photoreal 3D conceptual product image for private enterprise AI. A physical desktop AI inference appliance with stacked brushed metal blade modules in a small graphite-white rack, a small amber-orange status light, white-gray studio floor, restrained shadows, desirable real-world business hardware. Clean centered still life, no words, no logos, no floating holograms.

- `chatbot.webp` · Use case: product-mockup. Landscape 4:3 photoreal 3D conceptual product shot for enterprise chatbot software, a premium slim physical glass desktop touch terminal showing a minimal realistic app with abstract placeholder conversation bubbles and an orange assistant indicator, on a light gray pedestal with believable shadows. Oblique angle, centered, modern Korean enterprise industrial design photography. No readable letters, no logo, no floating elements.

- `crawler.webp` · Use case: product-mockup. Landscape 4:3 photoreal 3D product scene for an enterprise data crawler software tool, realistic desk-side graphite server edge appliance and a small separate translucent glass display panel together as a centered product shot, subtle amber lights and an abstract network of nodes rendered on the screen as UI. Brushed metal, clean gray studio, natural shadows and subdued glare. No words, no physical robot, no logo, minimal arrangement.

- `lab.webp` · Use case: ads-marketing. Ultra-wide cinematic landscape image for corporate website technology section. Photoreal high-end architectural shot of a robotics development lab, graphite factory floor, two ivory industrial collaborative robotics arms behind glass with tiny safety-orange accents, a clean metal prototype assembly cell, thin linear lighting on ceiling. Bright silvery industrial architecture at back, side walls darker, plenty of quiet shadow on left for text, wide-angle composition. Sophisticated, plausible research workplace. No humans, no labels or text.

- `contact.webp` · Use case: ads-marketing. Ultra-wide website background, photoreal cinematic detail of the articulated hand of a white and graphite industrial humanoid robot extending from far right, open fingers down, softly lit over a dark near-black high-end robotics lab backdrop, orange glow on right only. Left 60% minimal dark clean negative space where website text will overlay. Premium understated campaign photography, no text, no logos, cinematic technical detail, plausible geometry.

- `software-hero.webp` · Use case: ads-marketing. Cinematic ultra-wide 16:9 hero photograph for a corporate enterprise AI service. Photoreal 3D high-end private AI edge server in an advanced minimal gray data center. Rightmost 55 percent shows a side three quarter view of two tall beautiful brushed aluminum and graphite server racks, open grills, precise small bright amber status lights with thin orange accents. Left 45 percent almost empty deep gray architectural wall with subtle even gradients for overlaid white text and a bright orange button. Grounded polished neutral Korean industrial technology campaign, believable real devices, dramatic but readable and softly reflected lighting, grayscale and amber only. No writing, no logos, no people.

- `perception.webp` · Use case: ads-marketing. Asset for NEXA Robotics Korean corporate website technology story, 16:9 landscape, exceptionally photorealistic industrial design CGI. Close front three-quarter view of an ivory white and charcoal quadruped field robot with lens clusters and a compact lidar sensor, on its four articulated legs exploring a clean but operational industrial interior, checking a real pipe manifold with light reflected in its optical lenses. Believable industrial cameras and joints, brushed steel, gray epoxy and cool slate background, one restrained warm orange status light, ultrareal subtle reflections, eye-level camera, premium high-tech editorial photography. Sensory story conveyed physically. Strong centered composition with breathing room, no text, no logo, no holograms, no people.

- `planning.webp` · Use case: ads-marketing. Asset for NEXA Robotics Korean corporate website technology story, photorealistic commercial CGI wide 16:9. An industrial autonomous mobile robot with a low off-white and dark graphite rectangular chassis and thin orientation-amber light, carrying a gray storage tote, turning through a contemporary automated warehouse with neat shelves and another mobile robot in the distance. A slightly high viewpoint looking obliquely down a clean crossing, rows receding through large cathodic steel and concrete architecture, restrained palette of warm gray and charcoal, real painted orange lane marks on ground. Show a navigable path in real physical space. Premium editorial campaign. No text, no brands, no visual overlays, no people.

- `control.webp` · Use case: ads-marketing. Asset for NEXA Robotics Korean corporate website technology story, landscape 16:9, photorealistic robotics product-in-action commercial CGI. Tight three-quarter side view of cream white and graphite articulated six-axis industrial cobot reaching into an aluminum assembly work cell, precise two-finger graphite gripper accurately holding a small machined metal housing just above a fixture. Realistic metal fixture, subtle brushed texture and warm amber safety accent, clear mechanical geometry, neutral charcoal background and shallow depth of field, premium modern product campaign lighting. Cobot tooling and manipulation are the focus. No sparks, no logos, no text, no people, no holograms.

</details>
