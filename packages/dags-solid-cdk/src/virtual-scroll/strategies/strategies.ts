import { Accessor, batch, children, createSignal, Setter, Signal, untrack } from "solid-js";
import { VirtualScrollOrientation, VirtualScrollStrategy } from "../virtual-scroll";
import { getBttScrollAxisType, getRtlScrollAxisType, normalizePassiveListenerOptions } from "../../platform/platform";
import { _cancelTask, _createTaskObject, _scheduleAnimationFrameTask, _scheduleAsapTask, _scheduleMeasureTask } from "../../internals/schedulers";

interface _Viewport {
    getScrollOffset(): number;
    scrollByOffset(delta: number): void;
    getViewportSize(): number;
    dispose(): void;
}

class _ElementViewport implements _Viewport {
    private _eventOptions = normalizePassiveListenerOptions({ passive: true });
    private _observer: ResizeObserver;

    constructor(
        private _target: Element,
        private _container: Element,
        private _orientation: VirtualScrollOrientation,
        private _onScroll: () => void,
        onResize: () => void
    ) {
        _target.addEventListener('scroll', _onScroll, this._eventOptions);
        this._observer = new ResizeObserver(onResize);
        this._observer.observe(_target);
        if (_container.parentElement && _container.parentElement !== _target) {
            this._observer.observe(_container.parentElement);
        }
    }

    getScrollOffset(): number {
        const target = this._target;
        const targetRect = target.getBoundingClientRect();
        const containerRect = this._container.getBoundingClientRect();

        switch (this._orientation) {
            case 'verticalTtb':
                return (targetRect.top + target.clientTop) - containerRect.top;
            case 'verticalBtt':
                return containerRect.bottom - (targetRect.top + target.clientTop + target.clientHeight);
            case 'horizontalLtr':
                return (targetRect.left + target.clientLeft) - containerRect.left;
            case 'horizontalRtl':
                return containerRect.right - (targetRect.left + target.clientLeft + target.clientWidth);
        }
    }

    scrollByOffset(delta: number): void {
        if (delta === 0) return;
        const target = this._target;
        switch (this._orientation) {
            case 'verticalTtb':
                target.scrollTop += delta;
                break;
            case 'horizontalLtr':
                target.scrollLeft += delta;
                break;
            case 'verticalBtt': {
                switch (getBttScrollAxisType()) {
                    case 'normal':
                        target.scrollTop -= delta;
                        break;
                    case 'negated':
                        target.scrollTop -= delta;
                        break;
                }
                break;
            }
            case 'horizontalRtl': {
                switch (getRtlScrollAxisType()) {
                    case 'normal':
                        target.scrollLeft -= delta;
                        break;
                    case 'negated':
                        target.scrollLeft -= delta;
                        break;
                    case 'inverted':
                        target.scrollLeft += delta;
                        break;
                }
                break;
            }
        }
    }
    

    getViewportSize(): number {
        return this._orientation.startsWith('vertical')
            ? this._target.clientHeight
            : this._target.clientWidth;
    }

    dispose() {
        this._target.removeEventListener('scroll', this._onScroll, this._eventOptions);
        this._observer.disconnect();
    }
}

class _WindowViewport implements _Viewport {
    private _eventOptions = normalizePassiveListenerOptions({ passive: true });
    private _observer: ResizeObserver | null = null;

    constructor(
        private _target: Window,
        private _container: Element,
        private _orientation: VirtualScrollOrientation,
        private _onScroll: () => void,
        private _onResize: () => void
    ) {
        _target.addEventListener('scroll', _onScroll, this._eventOptions);
        _target.addEventListener('resize', _onResize, this._eventOptions);

        if (_container.parentElement) {
            this._observer = new ResizeObserver(_onResize);
            this._observer.observe(_container.parentElement);
        }
    }

    getScrollOffset(): number {
        const rect = this._container.getBoundingClientRect();
        switch (this._orientation) {
            case 'verticalTtb':
                return -rect.top;
            case 'verticalBtt':
                return rect.bottom - this._target.innerHeight;
            case 'horizontalLtr':
                return -rect.left;
            case 'horizontalRtl':
                return rect.right - this._target.innerWidth;
        }
    }

    scrollByOffset(delta: number): void {
        if (delta === 0) return;
        const target = this._target;
        switch (this._orientation) {
            case 'verticalTtb':
                target.scrollBy(0, delta);
                break;
            case 'horizontalLtr':
                target.scrollBy(delta, 0);
                break;
            case 'verticalBtt':
                target.scrollBy(0, -delta);
                break;
            case 'horizontalRtl':
                target.scrollBy(-delta, 0);
                break;
        }
    }

    getViewportSize(): number {
        return this._orientation.startsWith('vertical')
            ? this._target.innerHeight
            : this._target.innerWidth;
    }

    dispose() {
        this._target.removeEventListener('scroll', this._onScroll, this._eventOptions);
        this._target.removeEventListener('resize', this._onResize, this._eventOptions);
        this._observer?.disconnect();
    }
}

class _EstimatedSizeStrategy implements VirtualScrollStrategy {
    private _viewport: _Viewport = null!;
    private _orientation!: VirtualScrollOrientation;
    private _dataLength = 0;
    private _estimatedSize: number;
    private _bufferPx: number;
    private _sizes: number[] = [];
    private _ignoredScrollOffset = -1;
    private _scrollOffset = 0;
    private _children: Element[] | null = null;
    private _startIndex: Accessor<number>;
    private _setStartIndex: Setter<number>;
    private _renderCount: Accessor<number>;
    private _setRenderCount: Setter<number>;
    private _renderOffset: Accessor<number>;
    private _setRenderOffset: Setter<number>;
    private _contentSize: Accessor<number>;
    private _setContentSize: Setter<number>;
    private _updateTask = _createTaskObject(() => {
        const viewportSize = this._viewport.getViewportSize();
        const scrollOffset = this._viewport.getScrollOffset();
        const offsetStart = Math.max(0, scrollOffset - this._bufferPx);
        const offsetEnd = scrollOffset + viewportSize + this._bufferPx;
        const dataLength = this._dataLength;
        const sizes = this._sizes;
        const estimatedSize = this._estimatedSize;
        const currentStartIndex = untrack(this._startIndex);
        const currentRenderCount = untrack(this._renderCount);

        let newContentSize = 0;
        let newRenderOffset = 0
        let newStartIndex = -1;
        let newRenderCount = 0;

        for (let i = 0; i < dataLength; i++) {
            let size = sizes[i] ?? estimatedSize;
            if (newStartIndex < 0) {
                if (newContentSize + size > offsetStart) {
                    newStartIndex = i;
                    newRenderOffset = newContentSize;
                }
            } else if (newContentSize < offsetEnd) {
                newRenderCount++;
            }
            newContentSize += size;
        }

        if (newStartIndex < 0) {
            newStartIndex = Math.max(0, dataLength - 1);
        }

        if (newStartIndex >= currentStartIndex && newStartIndex + newRenderCount <= currentStartIndex + currentRenderCount) {
            this._setContentSize(newContentSize);
            return;
        }

        batch(() => {
            this._setContentSize(newContentSize);
            this._setRenderOffset(newRenderOffset);
            this._setStartIndex(newStartIndex);
            this._setRenderCount(newRenderCount);
        });
    });
    private _scrollTask = _createTaskObject(() => {
        if (this._correctionTask.queue) {
            _cancelTask(this._correctionTask);
            this._correctionTask.callback();
        }
        const currentOffset = this._viewport.getScrollOffset();
        if (this._ignoredScrollOffset > -1) {
            const ignored = this._ignoredScrollOffset;
            this._ignoredScrollOffset = -1;
            if (Math.abs(currentOffset - ignored) < 1) {
                this._scrollOffset = currentOffset;
                return;
            }
        }

        if (Math.abs(this._scrollOffset - currentOffset) >= 1) {
            this._scrollOffset = currentOffset
            this._scheduleUpdate();
        }
    });
    private _correctionTask = _createTaskObject(() => {
        const children = this._children!
        this._children = null;
        const viewport = this._viewport;
        const sizes = this._sizes;
        const startIndex = untrack(this._startIndex);
        const renderOffset = untrack(this._renderOffset);
        const scrollOffset = viewport.getScrollOffset();
        const length = children.length;
        
        let totalDelta = 0;
        let anchorDelta = 0;
        let currentPos = renderOffset;

        for (let i = 0; i < length; i++) {
            const sizeIndex = i + startIndex;
            const prevSize = sizes[sizeIndex] ?? this._estimatedSize;
            const childSize = this._getItemSize(children[i]);
            const diff = childSize - prevSize;

            if (diff !== 0) {
                totalDelta += diff;
                sizes[sizeIndex] = childSize;

                if (currentPos < scrollOffset) {
                    anchorDelta += diff;
                }
            }

            currentPos += childSize;
        }

        if (totalDelta !== 0) {
            this._setContentSize((curr) => curr + totalDelta);
        }

        if (anchorDelta !== 0 && scrollOffset > 0) {
            viewport.scrollByOffset(anchorDelta);
            this._ignoredScrollOffset = viewport.getScrollOffset();
        }

        if (totalDelta < 0) {
            this._scheduleUpdate();
        }
    });

    get startIndex(): number { return this._startIndex(); }

    get renderCount(): number { return this._renderCount(); }

    get renderOffset(): number { return this._renderOffset(); }

    get contentSize(): number { return this._contentSize(); }

    constructor(estimatedSize: number, bufferPx: number) {
        this._estimatedSize = Math.max(20, estimatedSize);
        this._bufferPx = Math.max(100, bufferPx);

        const [startIndex, setStartIndex] = createSignal(0);
        const [renderCount, setRenderCount] = createSignal(0);
        const [renderOffset, setRenderOffset] = createSignal(0);
        const [contentSize, setContentSize] = createSignal(0);

        this._startIndex = startIndex;
        this._setStartIndex = setStartIndex;
        this._renderCount = renderCount;
        this._setRenderCount = setRenderCount;
        this._renderOffset = renderOffset;
        this._setRenderOffset = setRenderOffset;
        this._contentSize = contentSize;
        this._setContentSize = setContentSize;
    }

    attach(viewport: Window | Element, container: Element, orientation: VirtualScrollOrientation, dataLength: number): void {
        
        this._orientation = orientation;
        this._dataLength = dataLength;

        this._viewport =
            viewport instanceof Window ?
            new _WindowViewport(viewport, container, orientation, this._scheduleOnScroll, this._scheduleUpdate) :
            new _ElementViewport(viewport, container, orientation, this._scheduleOnScroll, this._scheduleUpdate);

        this._scheduleUpdate();

        this._scrollOffset = this._viewport.getScrollOffset();
    }

    detach(): void {
        this._viewport.dispose();
        this._viewport = null!;
        this._children = null;
        _cancelTask(this._updateTask);
        _cancelTask(this._scrollTask);
        _cancelTask(this._correctionTask);
    }

    onDataLengthChanged(length: number): void {
        if (this._viewport == null) { return; }
        const prevLength = this._dataLength;
        this._dataLength = length;
        if (prevLength < length) {
            if (untrack(this._contentSize) < this._viewport.getViewportSize() + this._bufferPx * 2) {
                this._scheduleUpdate();
            } else {
                this._setContentSize((curr) => curr + (length - prevLength) * this._estimatedSize)
            }
        } else {
            this._sizes.length = length;
            this._scheduleUpdate();
        }
    }

    onDomContentChanged(children: Element[]): void {
        if (this._viewport == null) { return; }
        this._children = children;
        _scheduleMeasureTask(this._correctionTask);
    }

    private _getItemSize(item: Element): number {
        return this._orientation.startsWith('vertical')
                ? item.clientHeight
                : item.clientWidth;
    }

    private _scheduleUpdate = () => _scheduleAsapTask(this._updateTask);

    private _scheduleOnScroll = () => _scheduleAnimationFrameTask(this._scrollTask);
}