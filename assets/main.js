document.querySelectorAll('[data-year]').forEach(el => el.textContent = new Date().getFullYear());

const toggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('.nav');
if (toggle && nav) {
    toggle.addEventListener('click', () => {
        const open = nav.classList.toggle('open');
        toggle.setAttribute('aria-expanded', String(open));
        toggle.textContent = open ? '×' : '☰';
    });
}

document.querySelectorAll('[data-carousel]').forEach(carousel => {
    const slides = Array.from(carousel.querySelectorAll('.carousel-slide'));
    const indicators = Array.from(carousel.querySelectorAll('[data-carousel-indicator]'));
    const pauseButton = carousel.querySelector('[data-carousel-toggle]');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let activeIndex = 0;
    let isHovered = false;
    let hasFocus = false;
    let isPaused = reducedMotion.matches;
    let autoplayTimer;

    const showSlide = index => {
        activeIndex = (index + slides.length) % slides.length;
        slides.forEach((slide, slideIndex) => {
            slide.hidden = slideIndex !== activeIndex;
        });
        indicators.forEach((indicator, indicatorIndex) => {
            if (indicatorIndex === activeIndex) {
                indicator.setAttribute('aria-current', 'true');
            } else {
                indicator.removeAttribute('aria-current');
            }
        });
    };

    const updatePauseButton = () => {
        pauseButton.setAttribute('aria-pressed', String(isPaused));
        pauseButton.setAttribute(
            'aria-label',
            isPaused ? 'Relancer le défilement automatique' : 'Mettre en pause le défilement automatique'
        );
        pauseButton.textContent = isPaused ? '▶' : 'Ⅱ';
    };

    const syncAutoplay = () => {
        window.clearInterval(autoplayTimer);
        if (!isPaused && !isHovered && !hasFocus && !document.hidden && slides.length > 1) {
            autoplayTimer = window.setInterval(() => showSlide(activeIndex + 1), 5000);
        }
    };

    carousel.querySelector('[data-carousel-prev]').addEventListener('click', () => {
        showSlide(activeIndex - 1);
    });
    carousel.querySelector('[data-carousel-next]').addEventListener('click', () => {
        showSlide(activeIndex + 1);
    });
    indicators.forEach((indicator, index) => {
        indicator.addEventListener('click', () => showSlide(index));
    });
    pauseButton.addEventListener('click', () => {
        isPaused = !isPaused;
        updatePauseButton();
        syncAutoplay();
    });
    carousel.addEventListener('mouseenter', () => {
        isHovered = true;
        syncAutoplay();
    });
    carousel.addEventListener('mouseleave', () => {
        isHovered = false;
        syncAutoplay();
    });
    carousel.addEventListener('focusin', () => {
        hasFocus = true;
        syncAutoplay();
    });
    carousel.addEventListener('focusout', event => {
        if (!carousel.contains(event.relatedTarget)) {
            hasFocus = false;
            syncAutoplay();
        }
    });
    document.addEventListener('visibilitychange', syncAutoplay);
    reducedMotion.addEventListener('change', event => {
        if (event.matches) {
            isPaused = true;
            updatePauseButton();
            syncAutoplay();
        }
    });

    showSlide(activeIndex);
    updatePauseButton();
    syncAutoplay();
});


// Fenêtre de demande d'une nouvelle cousinade
const cousinadeModal = document.querySelector('#cousinade-modal');
document.querySelectorAll('[data-open-cousinade-modal]').forEach(button => {
    button.addEventListener('click', () => {
        if (cousinadeModal && typeof cousinadeModal.showModal === 'function') {
            cousinadeModal.showModal();
        }
    });
});
document.querySelectorAll('[data-close-cousinade-modal]').forEach(button => {
    button.addEventListener('click', () => cousinadeModal?.close());
});
if (cousinadeModal) {
    cousinadeModal.addEventListener('click', event => {
        if (event.target === cousinadeModal) cousinadeModal.close();
    });
}
