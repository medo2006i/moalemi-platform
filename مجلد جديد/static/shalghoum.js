/* معتمد شلغم — مساعد منصة مُعلّمي التفاعلي (أنمي 3D بعمق parallax + جولة إرشادية + صوت عربي) */
(() => {
  const ASSET_BASE = window.SHALGHOUM_ASSET_BASE || 'shalghoum';
  const POSES = {
    wave: `${ASSET_BASE}/wave.png`,
    explain: `${ASSET_BASE}/think.png`,
    laugh: `${ASSET_BASE}/laugh.png`,
    stop: `${ASSET_BASE}/think.png`,
    think: `${ASSET_BASE}/think.png`,
    thumbsup: `${ASSET_BASE}/thumbsup.png`,
  };
  const MOOD_LABELS = {
    wave: 'يرحّب بك',
    explain: 'يشرح الآن',
    laugh: 'سعيد ومبتسم',
    stop: 'توقف! تنبيه',
    think: 'نصيحة ذكية',
    thumbsup: 'ممتاز!',
  };
  const PARTICLES = {
    wave: ['✦', '👋', '✨'],
    explain: ['</>', '✦', '●'],
    laugh: ['✦', '★', '😄'],
    stop: ['!', '✋', '!'],
    think: ['?', '✦', '•'],
    thumbsup: ['★', '✦', '✓'],
  };

  // خطوات الجولة الإرشادية الكاملة بعد إنشاء الحساب أو عند طلب المساعدة
  const TOUR_STEPS = [
    {
      id: 'welcome',
      page: null,
      mood: 'wave',
      title: 'مرحباً! أنا معتمد شلغم',
      text: 'أهلاً بك يا أستاذ! أنا معتمد شلغم، مساعدك التفاعلي في منصة مُعلّمي. هذه المنصة تجمع لك إدارة طلابك وصفوفك ودرجاتك وحضورك وملاحظاتك وتقويم الامتحانات في مساحة سحابية واحدة خاصة بحسابك فقط.',
    },
    {
      id: 'dashboard',
      page: 'dashboard',
      mood: 'explain',
      title: 'لوحة التحكم',
      text: 'هنا لوحة التحكم الرئيسية! ترى فيها سريعاً إجمالي طلابك، عدد الصفوف، متوسط الدرجات، الطلاب المتفوقين والذين يحتاجون متابعة، مع تنبيهات الغياب المتتالي ومنحنى تقدم الصف.',
    },
    {
      id: 'students',
      page: 'students',
      mood: 'explain',
      title: 'قسم الطلاب',
      text: 'من قسم الطلاب تقدر تضيف طالباً جديداً أو تبحث عنه فوراً، وتفتح ملفه الكامل لتعديل بياناته، أو تسجيل حضوره وغيابه، أو إضافة الدرجات والملاحظات، وحتى طباعة تقريره!',
    },
    {
      id: 'classes',
      page: 'classes',
      mood: 'explain',
      title: 'الصفوف والمدارس',
      text: 'إذا كنت تدرّس في أكثر من مدرسة أو صف، هذا القسم ينظّمهم لك بشكل مرتب. أضف اسم المدرسة والصف، ثم افتح قائمة طلاب أي صف بضغطة واحدة.',
    },
    {
      id: 'notes',
      page: 'notes',
      mood: 'think',
      title: 'ملاحظات الطلبة',
      text: 'نصيحة من معتمد شلغم: سجّل ملاحظاتك السلوكية أو التعليمية فور حدوثها هنا! كل ملاحظة ترتبط تلقائياً بطالبها وتاريخها لتعود إليها بسهولة وقت الحاجة.',
    },
    {
      id: 'reports',
      page: 'reports',
      mood: 'thumbsup',
      title: 'التقارير والتحليل',
      text: 'قسم التقارير يحسب لك تلقائياً ملخص الصف الأسبوعي أو الشهري وتوزيع التقديرات، ويجهّز لك مسودة رسالة واتساب لكل طالب لتراجعها قبل إرسالها!',
    },
    {
      id: 'contacts',
      page: 'contacts',
      mood: 'stop',
      title: 'جهات الاتصال (معلومة مهمة!)',
      text: 'توقف لحظة! معلومة مهمة جداً هنا: عند إدخال رقم هاتف الطالب أو ولي الأمر، اكتب الرقم صحيحاً (ليبي بصيغة 09... أو دولي بصيغة +218...) حتى يعمل زرا الاتصال وواتساب بشكل سليم بدون أي خطأ!',
    },
    {
      id: 'calendar',
      page: 'calendar',
      mood: 'explain',
      title: 'التقويم ومواعيد الامتحانات',
      text: 'في التقويم الدراسي تظهر تقييماتك وحضورك وملاحظاتك على أيام الشهر، وتقدر تضيف مواعيد الامتحانات وتفعّل تذكيرات المتصفح حتى لا يفوتك أي موعد.',
    },
    {
      id: 'settings',
      page: 'settings',
      mood: 'laugh',
      title: 'الإعدادات والانطلاق!',
      text: 'وأخيراً قسم الإعدادات: منه تغيّر اللغة وحجم النص وتأخذ نسخة احتياطية من بياناتك أو تستورد JSON وCSV. هكذا انتهت جولتنا — أنا موجود هنا في الزاوية دائماً لو احتجت مساعدة أو إذا صار أي خطأ!',
    },
  ];

  // نصائح سريعة عند الضغط على معتمد شلغم في أي صفحة خارج الجولة
  const PAGE_TIPS = {
    dashboard: { mood: 'wave', title: 'لوحة التحكم', text: 'ابدأ بإضافة صف من «الصفوف» ثم أضف طلابك، وستمتلئ هذه اللوحة تلقائياً بالإحصائيات والمنحنيات!' },
    students: { mood: 'explain', title: 'نصيحة في الطلاب', text: 'اضغط على أي طالب في الجدول لفتح ملفه الكامل وإضافة درجاته أو حضوره أو ملاحظاته.' },
    classes: { mood: 'explain', title: 'الصفوف والمدارس', text: 'تقدر تضيف أكثر من مدرسة وأكثر من صف لكل مدرسة، والصفوف القديمة تظهر تحت «مدرستي».' },
    notes: { mood: 'think', title: 'ملاحظات الطلبة', text: 'استخدم هذا القسم لتوثيق المتابعة التربوية، ويمكنك فتح ملف الطالب أو حذف الملاحظة من هنا.' },
    reports: { mood: 'thumbsup', title: 'التقارير الدورية', text: 'بدّل بين التقرير الأسبوعي والشهري، واضغط «مراجعة رسالة واتساب» لفتح مسودة جاهزة للمراجعة.' },
    contacts: { mood: 'stop', title: 'تنبيه الأرقام!', text: 'تأكد أن رقم الطالب بصيغة صحيحة مثل 0912345678 أو +218912345678 — أنا أنظّف المسافات والرموز تلقائياً عند الاتصال!' },
    calendar: { mood: 'explain', title: 'تذكيرات الامتحان', text: 'فعّل إشعارات الامتحان ليصلك تذكير في المتصفح في وقت الامتحان طالما الصفحة مفتوحة.' },
    settings: { mood: 'laugh', title: 'الإعدادات والنسخ الاحتياطي', text: 'أنصحك بتنزيل نسخة JSON من بياناتك بين فترة وأخرى كاحتياط إضافي!' },
    about: { mood: 'wave', title: 'عن مُعلّمي', text: 'أنا معتمد شلغم، رفيقك الذكي داخل مُعلّمي. لو تبي إعادة الجولة كاملة اضغط زر «ابدأ الجولة»!' },
  };

  let currentStep = 0;
  let inTour = false;
  let currentMood = 'wave';
  let autoHideTimer = null;

  // تحميل الصور مسبقاً حتى يكون تبديل الحركات فورياً بدون وميض
  Object.values(POSES).forEach((src) => {
    const img = new Image();
    img.src = src;
  });

  // إنشاء الواجهة
  const launcher = document.createElement('button');
  launcher.type = 'button';
  launcher.className = 'shalghoum-launcher';
  launcher.hidden = true;
  launcher.setAttribute('aria-label', 'فتح المساعد معتمد شلغم');
  launcher.innerHTML = `
    <span class="shalghoum-launcher-avatar">
      <img src="${POSES.wave}" alt="معتمد شلغم">
      <i class="shalghoum-launcher-dot" aria-hidden="true"></i>
    </span>
    <span class="shalghoum-launcher-text">
      <b>معتمد شلغم</b>
      <small>مساعدك التفاعلي</small>
    </span>
  `;

  const widget = document.createElement('aside');
  widget.className = 'shalghoum-widget';
  widget.hidden = true;
  widget.dataset.mood = 'wave';
  widget.setAttribute('role', 'dialog');
  widget.setAttribute('aria-modal', 'true');
  widget.setAttribute('aria-labelledby', 'shalghoum-card-title');
  widget.innerHTML = `
    <div class="shalghoum-stage-wrap">
      <div class="shalghoum-stage" id="shalghoum-stage">
        <div class="shalghoum-halo" aria-hidden="true"></div>
        <div class="shalghoum-ring" aria-hidden="true"></div>
        <div class="shalghoum-ground-shadow" aria-hidden="true"></div>
        <div class="shalghoum-particles" id="shalghoum-particles" aria-hidden="true"></div>
        <img class="shalghoum-figure" id="shalghoum-figure" src="${POSES.wave}" alt="معتمد شلغم مساعد مُعلّمي">
        <span class="shalghoum-mood-pill" id="shalghoum-mood-pill">
          <span id="shalghoum-mood-text">${MOOD_LABELS.wave}</span>
        </span>
      </div>
    </div>
    <div class="shalghoum-card">
      <div class="shalghoum-card-head">
        <div class="shalghoum-title-group">
          <span class="shalghoum-step-badge" id="shalghoum-step-badge">1 / ${TOUR_STEPS.length}</span>
          <h3 class="shalghoum-card-title" id="shalghoum-card-title">مرحباً! أنا معتمد شلغم</h3>
        </div>
        <div class="shalghoum-icon-actions">
          <button type="button" class="shalghoum-icon-btn" id="shalghoum-close-btn" title="إخفاء" aria-label="إخفاء معتمد شلغم">×</button>
        </div>
      </div>
      <p class="shalghoum-message" id="shalghoum-message"></p>
      <div class="shalghoum-progress" id="shalghoum-progress" aria-hidden="true"><i id="shalghoum-progress-bar"></i></div>
      <div class="shalghoum-nav" id="shalghoum-nav">
        <button type="button" class="shalghoum-nav-btn" id="shalghoum-prev-btn">السابق</button>
        <button type="button" class="shalghoum-nav-btn primary" id="shalghoum-next-btn">التالي</button>
        <button type="button" class="shalghoum-nav-btn ghost" id="shalghoum-tour-btn" hidden>إعادة الجولة</button>
      </div>
    </div>
  `;

  document.body.append(launcher, widget);

  const stage = widget.querySelector('#shalghoum-stage');
  const figure = widget.querySelector('#shalghoum-figure');
  const particlesBox = widget.querySelector('#shalghoum-particles');
  const moodText = widget.querySelector('#shalghoum-mood-text');
  const stepBadge = widget.querySelector('#shalghoum-step-badge');
  const cardTitle = widget.querySelector('#shalghoum-card-title');
  const messageEl = widget.querySelector('#shalghoum-message');
  const progressWrap = widget.querySelector('#shalghoum-progress');
  const progressBar = widget.querySelector('#shalghoum-progress-bar');
  const closeBtn = widget.querySelector('#shalghoum-close-btn');
  const prevBtn = widget.querySelector('#shalghoum-prev-btn');
  const nextBtn = widget.querySelector('#shalghoum-next-btn');
  const tourBtn = widget.querySelector('#shalghoum-tour-btn');

  function clearSpotlight() {
    document.querySelectorAll('.nav-link.shalghoum-spotlight').forEach((el) => el.classList.remove('shalghoum-spotlight'));
  }

  function highlightNav(page) {
    clearSpotlight();
    if (!page) return;
    const target = document.querySelector(`.nav-link[data-page="${page}"]`);
    if (target) target.classList.add('shalghoum-spotlight');
  }

  function renderParticles(mood) {
    const items = PARTICLES[mood] || PARTICLES.wave;
    particlesBox.innerHTML = items
      .map((symbol, idx) => `<span class="shalghoum-particle p${idx + 1}">${symbol}</span>`)
      .join('');
  }

  function setMood(mood) {
    const nextMood = POSES[mood] ? mood : 'wave';
    currentMood = nextMood;
    widget.dataset.mood = nextMood;
    // إعادة تشغيل حركة الأنيميشن عند الضغط على نفس المزاج
    figure.style.animation = 'none';
    void figure.offsetWidth;
    figure.style.animation = '';
    figure.src = POSES[nextMood];
    moodText.textContent = MOOD_LABELS[nextMood] || '';
    renderParticles(nextMood);
  }

  function openWidget() {
    clearTimeout(autoHideTimer);
    const wasHidden = widget.hidden;
    widget.hidden = false;
    launcher.hidden = true;
    if (wasHidden) {
      requestAnimationFrame(() => {
        if (!widget.hidden) closeBtn.focus({ preventScroll: true });
      });
    }
  }

  function closeWidget() {
    clearTimeout(autoHideTimer);
    clearSpotlight();
    inTour = false;
    widget.hidden = true;
    launcher.hidden = false;
    launcher.focus({ preventScroll: true });
  }

  function navigateTo(page) {
    if (!page) return;
    if (typeof window.MoalemiNavigate === 'function') {
      window.MoalemiNavigate(page);
    } else {
      document.querySelector(`.nav-link[data-page="${page}"]`)?.click();
    }
  }

  function showTourStep(index) {
    inTour = true;
    currentStep = Math.max(0, Math.min(TOUR_STEPS.length - 1, index));
    const step = TOUR_STEPS[currentStep];
    if (step.page) navigateTo(step.page);
    highlightNav(step.page);

    openWidget();
    setMood(step.mood);
    cardTitle.textContent = step.title;
    messageEl.textContent = step.text;
    stepBadge.hidden = false;
    stepBadge.textContent = `${currentStep + 1} / ${TOUR_STEPS.length}`;
    progressWrap.hidden = false;
    progressBar.style.width = `${((currentStep + 1) / TOUR_STEPS.length) * 100}%`;
    prevBtn.hidden = false;
    prevBtn.disabled = currentStep === 0;
    nextBtn.hidden = false;
    nextBtn.textContent = currentStep === TOUR_STEPS.length - 1 ? 'إنهاء الجولة 🎉' : 'التالي ←';
    tourBtn.hidden = true;
  }

  function say(text, options = {}) {
    const { mood = 'explain', title = 'معتمد شلغم', autoHideMs = 0 } = options;
    inTour = false;
    clearSpotlight();
    openWidget();
    setMood(mood);
    cardTitle.textContent = title;
    messageEl.textContent = text;
    stepBadge.hidden = true;
    progressWrap.hidden = true;
    prevBtn.hidden = true;
    nextBtn.hidden = true;
    tourBtn.hidden = false;
    if (autoHideMs > 0) {
      clearTimeout(autoHideTimer);
      autoHideTimer = setTimeout(closeWidget, autoHideMs);
    }
  }

  function currentPageName() {
    const active = document.querySelector('.nav-link.active');
    return active?.dataset.page || (location.hash ? location.hash.slice(1) : 'dashboard') || 'dashboard';
  }

  function showPageTip() {
    const page = currentPageName();
    const tip = PAGE_TIPS[page] || PAGE_TIPS.dashboard;
    say(tip.text, { mood: tip.mood, title: tip.title });
  }

  function startTour(fromIndex = 0) {
    showTourStep(fromIndex);
  }

  // تتبع حركة الماوس/اللمس لإعطاء عمق 3D حقيقي ناعم للشخصية
  function applyTilt(clientX, clientY) {
    if (widget.hidden) return;
    const rect = stage.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = Math.max(-1, Math.min(1, (clientX - cx) / 260));
    const dy = Math.max(-1, Math.min(1, (clientY - cy) / 260));
    stage.style.setProperty('--ry', `${(dx * 11).toFixed(2)}deg`);
    stage.style.setProperty('--rx', `${(-dy * 8).toFixed(2)}deg`);
  }
  window.addEventListener('pointermove', (e) => applyTilt(e.clientX, e.clientY), { passive: true });
  stage.addEventListener('click', () => {
    const lines = {
      laugh: 'هاها! يسعدني إنك تستخدم مُعلّمي اليوم، بالتوفيق يا أستاذ!',
      wave: 'أهلاً وسهلاً! أنا معتمد شلغم، اضغط «إعادة الجولة» لو تبي أشرح لك كل الصفحات.',
      stop: 'توقف لحظة! بس كنت أتأكد إن كل شيء تمام — كمل شغلك!',
      thumbsup: 'شغل ممتاز يا أستاذ! استمر على هذا المستوى!',
      think: 'فكرة ذكية! جرب قسم التقارير الأسبوعية لمتابعة مستوى صفك بسرعة.',
    };
    const moods = Object.keys(lines);
    const pick = moods[(moods.indexOf(currentMood) + 1) % moods.length];
    if (inTour) {
      setMood(pick);
    } else {
      say(lines[pick], { mood: pick, title: 'معتمد شلغم' });
    }
  });

  // أحداث الأزرار
  launcher.addEventListener('click', () => showPageTip());
  widget.addEventListener('click', (event) => {
    if (event.target === widget) closeWidget();
  });
  document.addEventListener('keydown', (event) => {
    if (widget.hidden) return;
    if (event.key === 'Escape') {
      closeWidget();
      return;
    }
    if (event.key !== 'Tab') return;

    const focusable = [...widget.querySelectorAll('button:not([hidden]):not([disabled])')];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!widget.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  closeBtn.addEventListener('click', closeWidget);
  prevBtn.addEventListener('click', () => showTourStep(currentStep - 1));
  nextBtn.addEventListener('click', () => {
    if (currentStep >= TOUR_STEPS.length - 1) {
      markTourSeen();
      say('ممتاز! أنت جاهز الآن. اضغط على صورتي في الزاوية متى ما احتجت مساعدة!', {
        mood: 'thumbsup',
        title: 'بالتوفيق يا أستاذ!',
        autoHideMs: 5500,
      });
      return;
    }
    showTourStep(currentStep + 1);
  });
  tourBtn.addEventListener('click', () => startTour(0));

  let activeOwnerId = '';
  function markTourSeen() {
    localStorage.removeItem('moalemi_shalghoum_onboarding');
    if (activeOwnerId) localStorage.setItem(`moalemi_shalghoum_seen:${activeOwnerId}`, '1');
  }

  // التفاعل التلقائي بعد إنشاء الحساب أو عند الدخول الأول لمساحة جديدة
  window.addEventListener('moalemi:workspace-ready', (event) => {
    const detail = event.detail || {};
    activeOwnerId = String(detail.ownerId || '');
    const explicitOnboarding = localStorage.getItem('moalemi_shalghoum_onboarding') === '1';
    const seenKey = activeOwnerId ? `moalemi_shalghoum_seen:${activeOwnerId}` : '';
    const isFirstTime = detail.isNew && (!seenKey || localStorage.getItem(seenKey) !== '1');
    if (explicitOnboarding || isFirstTime) {
      markTourSeen();
      setTimeout(() => startTour(0), 650);
    } else {
      launcher.hidden = false;
    }
  });

  // التفاعل التلقائي اللطيف مع الأخطاء والتنبيهات داخل التطبيق
  window.addEventListener('moalemi:toast', (event) => {
    const text = String(event.detail?.text || '').trim();
    if (!text) return;
    if (/تحقق من|تعذر|غير صالح|لم أجد|أضف مدرسة|أدخل اسم|خطأ/.test(text)) {
      say(`توقف لحظة! ${text}`, { mood: 'stop', title: 'تنبيه من معتمد شلغم', autoHideMs: 6500 });
    }
  });

  // واجهة عامة للاستخدام من أي ملف أو معاينة
  window.Shalghoum = window.MoatamedShalgham = {
    startTour,
    showStep: showTourStep,
    showPageTip,
    say,
    stop: (text) => say(text, { mood: 'stop', title: 'توقف لحظة!' }),
    laugh: (text) => say(text, { mood: 'laugh', title: 'معتمد شلغم يضحك!' }),
    celebrate: (text) => say(text, { mood: 'thumbsup', title: 'أحسنت يا أستاذ!' }),
    setMood,
    open: openWidget,
    close: closeWidget,
    steps: TOUR_STEPS,
  };
})();
