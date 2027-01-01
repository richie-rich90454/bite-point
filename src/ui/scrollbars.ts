export interface ScrollbarOptions {
    track: HTMLElement;
    thumb: HTMLElement;
    target: HTMLElement;
    isOverlayHidden: () => boolean;
}

export interface ScrollbarBinding {
    update(): void;
}

export function bindScrollbar(options: ScrollbarOptions): ScrollbarBinding {
    const { track, thumb, target, isOverlayHidden } = options;
    let drag: { startY: number; startScroll: number } | null = null;

    const update = (): void => {
        const max = target.scrollHeight - target.clientHeight;
        if (max <= 1 || isOverlayHidden()) {
            track.hidden = true;
            return;
        }
        track.hidden = false;
        const trackHeight = track.clientHeight;
        const thumbHeight = Math.max(32, (target.clientHeight / target.scrollHeight) * trackHeight);
        const top = (target.scrollTop / max) * (trackHeight - thumbHeight);
        thumb.style.height = `${thumbHeight}px`;
        thumb.style.transform = `translateY(${top}px)`;
    };

    target.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    track.addEventListener("pointerdown", (event) => {
        if (event.target === thumb) return;
        const rect = track.getBoundingClientRect();
        const fraction = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
        target.scrollTop = fraction * (target.scrollHeight - target.clientHeight);
    });
    thumb.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        thumb.setPointerCapture(event.pointerId);
        drag = { startY: event.clientY, startScroll: target.scrollTop };
    });
    thumb.addEventListener("pointermove", (event) => {
        if (!drag) return;
        const max = target.scrollHeight - target.clientHeight;
        const usable = Math.max(1, track.clientHeight - thumb.offsetHeight);
        const delta = event.clientY - drag.startY;
        target.scrollTop = drag.startScroll + (delta / usable) * max;
    });
    const endDrag = (): void => {
        drag = null;
    };
    thumb.addEventListener("pointerup", endDrag);
    thumb.addEventListener("pointercancel", endDrag);

    return { update };
}
