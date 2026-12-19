/** jsdom does no layout and has no ResizeObserver: report one fixed width. */
class FixedWidthObserver implements ResizeObserver {
  private readonly callback: ResizeObserverCallback;

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }

  observe(): void {
    this.callback([{ contentRect: { width: 600 } } as ResizeObserverEntry], this);
  }

  unobserve = vi.fn();
  disconnect = vi.fn();
}

vi.stubGlobal('ResizeObserver', FixedWidthObserver);
