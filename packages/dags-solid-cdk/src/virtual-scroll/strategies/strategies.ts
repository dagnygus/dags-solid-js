import { Accessor, batch, createRenderEffect, createSignal, getListener, getOwner, runWithOwner, Setter, untrack } from "solid-js";
import { VirtualScrollAttachOptions, VirtualScrollOrientation, VirtualScrollStrategy } from "../virtual-scroll";
import { getBttScrollAxisType, getRtlScrollAxisType, normalizePassiveListenerOptions } from "../../platform/platform";
import { _cancelTask, _createTaskObject, _scheduleAnimationFrameTask, _scheduleAsapTask, _scheduleImmediateTask, _scheduleMeasureTask } from "../../internals/schedulers";
import { isDev } from "solid-js/web";
import { _assertIsArray, _assertIsElement, _assertIsFalsy, _assertIsFiniteNumber, _assertIsNotNaN, _assertIsNumber, _assertIsObjectExcludingArray, _assertIsOneOf, _assertIsOptionalFunction, _assertIsTrue } from "../../internals/common-assertions";

interface _Viewport {
    getScrollOffset(): number;
    scrollByOffset(delta: number): void;
    getViewportSize(): number;
    getWidth(): number
    getHeight(): number;
    dispose(): void;
}

export interface VirtualScrollStrategyBaseOptions {
    bufferPx: number;
    recordLength: number;
}

export interface EstimatedRecordSizeStrategyOptions extends VirtualScrollStrategyBaseOptions {
    estimatedSize: number;
}

export interface FixedRecordSizeStrategyOptions extends VirtualScrollStrategyBaseOptions {
    expectedRecordSize: number;
}

function _assertAttachArgumentsAreCorrect(options: VirtualScrollAttachOptions): true {
    return (
        _assertIsObjectExcludingArray(
            options,
            'VirtualScrollStrategy.attach(): Invalid argument! Expected an non array object.'
        ) && _assertIsTrue(
            options.viewport instanceof Window || options.viewport instanceof Element,
            'VirtualScrollStrategy.attach({ viewport }): Invalid argument! Expected the \'viewport\' property to be a window or an instance of Element.'
        ) && _assertIsElement(
            options.container,
            'VirtualScrollStrategy.attach({ container }): Invalid argument! Expected the \'container\' property an instance of Element.'
        ) && _assertIsOneOf(
            options.orientation,
            [ 'verticalTtb', 'verticalBtt', 'horizontalLtr', 'horizontalRtl' ],
            'VirtualScrollStrategy.attach({ orientation }): Invalid argument! Expected the \'orientation\' property ' +
            'to be one of the following values: \'verticalTtb\', \'verticalBtt\', \'horizontalLtr\', \'horizontalRtl\'.'
        ) && _assertIsNumber(
            options.dataLength,
            'VirtualScrollStrategy.attach({ dataLength }): Invalid argument! Expected the \'dataLength\' property a number.'
        ) && _assertIsNotNaN(
            options.dataLength,
            'VirtualScrollStrategy.attach({ dataLength }): Invalid argument! NaN is not supported.'
        ) && _assertIsFiniteNumber(
            options.dataLength,
            'VirtualScrollStrategy.attach({ dataLength }): Invalid argument! Infinite numbers are not supported.'
        ) && _assertIsOptionalFunction(
            options.elementFilter,
            'VirtualScrollStrategy.attach({ elementFilter }): Invalid argument! Expected the \'elementFilter\' property to be a function or nothing'
        )
    );
}

function _assertOnDataLengthChangedArgumentIsCorrect(dataLength: number): true {
    return (
        _assertIsNumber(
            dataLength,
            'VirtualScrollStrategy.onDomContentChanged(): Invalid argument! Expected a number.'
        ) && _assertIsNotNaN(
            dataLength,
            'VirtualScrollStrategy.onDomContentChanged(): Invalid argument! NaN is not supported.'
        ) && _assertIsFiniteNumber(
            dataLength,
            'VirtualScrollStrategy.onDomContentChanged(): Invalid argument! Infinite numbers are not supported.'
        )
    );
}

class _ElementViewport implements _Viewport {
    private _eventOptions = normalizePassiveListenerOptions({ passive: true });
    private _observer: ResizeObserver | null = null;

    constructor(
        private _target: Element,
        private _container: Element,
        private _orientation: VirtualScrollOrientation,
        private _onScroll: () => void,
        onResize: () => void
    ) {
        _target.addEventListener('scroll', _onScroll, this._eventOptions);
        let newlyObservedContainer = true;
        let newlyObservedTarget = true;
        this._observer = new ResizeObserver((entries) => {
            let shouldCallOnResize = false;
            for (const entry of entries) {
                if (entry.target === _target && newlyObservedTarget) {
                    newlyObservedTarget = false
                    continue
                }
                if (entry.target === _container && newlyObservedContainer) {
                    newlyObservedContainer = false;
                    continue;
                }

                shouldCallOnResize = true;
            }

            if (shouldCallOnResize) {
                onResize();
            }
        });
        this._observer.observe(_target);
        this._observer.observe(_container);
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

    getWidth(): number {
        return this._target.clientWidth;
    }

    getHeight(): number {
        return this._target.clientHeight;
    }

    dispose() {
        this._target.removeEventListener('scroll', this._onScroll, this._eventOptions);
        this._observer?.disconnect();
    }
}

/** @internal */
class _WindowViewport implements _Viewport {
    private _eventOptions = normalizePassiveListenerOptions({ passive: true });
    private _observer: ResizeObserver;

    constructor(
        private _target: Window,
        private _container: Element,
        private _orientation: VirtualScrollOrientation,
        private _onScroll: () => void,
        private _onResize: () => void
    ) {
        _target.addEventListener('scroll', _onScroll, this._eventOptions);
        _target.addEventListener('resize', _onResize, this._eventOptions);
        let newlyObserved = false;
        this._observer = new ResizeObserver(() => {
            if (newlyObserved) {
                newlyObserved = false;
                return;
            }
            _onResize();
            this._observer.observe(_container);
            newlyObserved = true;
        });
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
                target.scrollBy({ top: delta, behavior: 'instant' });
                break;
            case 'horizontalLtr':
                target.scrollBy({ left: delta, behavior: 'instant' });
                break;
            case 'verticalBtt':
                target.scrollBy({ top: -delta, behavior: 'instant' });
                break;
            case 'horizontalRtl':
                target.scrollBy({ left: -delta, behavior: 'instant' });
                break;
        }
    }

    getViewportSize(): number {
        return this._orientation.startsWith('vertical')
            ? this._target.innerHeight
            : this._target.innerWidth;
    }

    getWidth(): number {
        return this._target.innerWidth;
    }

    getHeight(): number {
        return this._target.innerHeight;
    }

    dispose() {
        this._target.removeEventListener('scroll', this._onScroll, this._eventOptions);
        if (this._onResize) {
            this._target.removeEventListener('resize', this._onResize, this._eventOptions);
        }
        this._observer?.disconnect();
    }
}

/** @internal */
export const _noopVirtualScrollStrategy: VirtualScrollStrategy = {

    get startIndex() { return 0 },

    get renderCount() { return 0 },

    get renderOffset() { return 0 },

    get contentSize() { return 0 },

    attach(): void { /* Noop */ },

    detach(): void { /* Noop */ },

    onDataLengthChanged(): void { /* Noop */ },

    onDomContentChanged(): void { /* Noop */ },

    onDomContentResized(): void { /* Noop */ },

}

/** @internal */
export class _EstimatedRecordSizeStrategy implements VirtualScrollStrategy {
    private _viewport: _Viewport = null!;
    private _orientation!: VirtualScrollOrientation;
    private _container: Element = null!;
    private _resizeObserverTrigger: HTMLElement = null!;
    private _dataLength = 0;
    private _elementFilter?: ((element: Element) => boolean);
    private _estimatedSize!: number;
    private _bufferPx!: number;
    private _sizes: number[] = [];
    private _ignoredScrollOffset = -1;
    private _scrollOffset = 0;
    private _recordLength!: number
    private _isScrollingBackwards = false;
    private _recalculateContentSize = true;
    private _isVertical!: boolean
    private _containerCrossSize = 0;
    private _viewportWidth = 0;
    private _viewportHeight = 0;
    private _newlyObserved = false;
    private _startIndex: Accessor<number>;
    private _setStartIndex: Setter<number>;
    private _renderCount: Accessor<number>;
    private _setRenderCount: Setter<number>;
    private _renderOffset: Accessor<number>;
    private _setRenderOffset: Setter<number>;
    private _contentSize: Accessor<number>;
    private _setContentSize: Setter<number>;
    private _isResizePhase = false
    private _resizePhaseEndedTask = _createTaskObject(() => { this._isResizePhase = false; });
    private _resizeObserver = new ResizeObserver(() => {
        if (this._newlyObserved) {
            this._newlyObserved = false;
            return;
        }
        this._isResizePhase = true;
        _scheduleAsapTask(this._correctionTask);
        _scheduleImmediateTask(this._resizePhaseEndedTask);
    });
    private _updateTask = _createTaskObject(() => {
        const viewportSize = this._viewport.getViewportSize();
        const scrollOffset = this._viewport.getScrollOffset();
        const offsetStart = Math.max(0, scrollOffset - this._bufferPx);
        const offsetEnd = scrollOffset + viewportSize + this._bufferPx;
        const dataLength = this._dataLength;
        const recordLength = this._recordLength;
        const recordCount = Math.ceil(dataLength / recordLength);
        const sizes = this._sizes;
        const estimatedSize = this._estimatedSize;
        const currentStartIndex = untrack(this._startIndex);
        const currentRenderCount = untrack(this._renderCount);
        const currentRenderOffset = untrack(this._renderOffset);
        const recalculateContentSize = this._recalculateContentSize;

        const canStartFromCurrent = !recalculateContentSize && offsetStart >= currentRenderOffset;
        const loopStart = canStartFromCurrent ? Math.floor(currentStartIndex / recordLength) : 0;
        let currentPos = canStartFromCurrent ? currentRenderOffset : 0;

        let newRenderOffset = 0;
        let newStartRecord = -1;
        let newRenderRecordCount = 0;

        for (let i = loopStart; i < recordCount; i++) {
            const size = sizes[i] ?? estimatedSize;
            if (newStartRecord < 0) {
                if (currentPos + size > offsetStart) {
                    newStartRecord = i;
                    newRenderOffset = currentPos;
                }
            } else if (currentPos < offsetEnd) {
                newRenderRecordCount++;
            } else if (!recalculateContentSize) {
                break;
            }
            currentPos += size;
        }

        const newContentSize = recalculateContentSize ? currentPos : untrack(this._contentSize);
        this._recalculateContentSize = false;

        if (newStartRecord < 0) {
            newStartRecord = Math.max(0, recordCount - 1);
            newRenderOffset = Math.max(0, newContentSize - (sizes[newStartRecord] ?? estimatedSize));
        }

        const newStartIndex = newStartRecord * recordLength;
        const newRenderCount = recordCount === 0 ? 0 : Math.min(
            Math.max(0, dataLength - newStartIndex),
            (newRenderRecordCount + 1) * recordLength
        );

        this._containerCrossSize = this._isVertical ? this._container.clientWidth : this._container.clientHeight;
        this._viewportWidth = this._viewport.getWidth();
        this._viewportHeight = this._viewport.getHeight();

        if (newStartIndex >= currentStartIndex && newStartIndex + newRenderCount <= currentStartIndex + currentRenderCount) {
            batch(() => {
                if (recalculateContentSize) {
                    this._setContentSize(newContentSize);
                }
                if (newStartIndex === currentStartIndex) {
                    this._setRenderOffset(newRenderOffset);
                }
            });
            return;
        }

        batch(() => {
            if (recalculateContentSize) {
                this._setContentSize(newContentSize);
            }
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
            this._isScrollingBackwards = currentOffset < this._scrollOffset;
            this._scrollOffset = currentOffset;
            _scheduleAsapTask(this._updateTask);
        }
    });
    private _correctionTask = _createTaskObject(() => {
        const elementFilter = this._elementFilter;
        const container = this._container;
        const elements: Element[] = []
        const children = container.children
        const startIndex = untrack(this._startIndex);

        for (const child of children) {
            if (elementFilter) {
                if (elementFilter(child)) {
                    elements.push(child);
                }
            } else {
                elements.push(child);
            }
        }
        
        if (isDev) {
            const renderCount = untrack(this._renderCount);
            const expectedCount = Math.min(Math.max(0, this._dataLength - startIndex), renderCount);
            isDev && _assertIsTrue(
                elements.length === expectedCount,
                `VirtualScrollStrategy.onDomContentChanged(): DOM mismatch! Expected ${expectedCount} rendered elements, got ${elements.length}.`
            );
        }


        const viewport = this._viewport;
        const sizes = this._sizes;
        const recordLength = this._recordLength;
        const startRecord = Math.floor(startIndex / recordLength);
        const renderOffset = untrack(this._renderOffset);
        const scrollOffset = viewport.getScrollOffset();
        const length = elements.length;
        const containerRect = container.getBoundingClientRect();

        let totalDelta = 0;
        let anchorDelta = 0;
        let currentPos = renderOffset;
        let recordMaxSize = 0;
        let recordOffset = 0;

        for (let i = 0; i < length; i++) {
            const childSize = this._getItemSize(elements[i], containerRect, currentPos);
            if (childSize > recordMaxSize) {
                recordMaxSize = childSize;
            }

            if ((i + 1) % recordLength === 0 || (i === length - 1 && startIndex + length >= this._dataLength)) {
                const sizeIndex = startRecord + recordOffset;
                const prevSize = sizes[sizeIndex] ?? this._estimatedSize;
                const diff = recordMaxSize - prevSize;

                if (diff !== 0) {
                    totalDelta += diff;
                    sizes[sizeIndex] = recordMaxSize;

                    if (currentPos < scrollOffset) {
                        anchorDelta += diff;
                    }
                }

                currentPos += recordMaxSize;
                recordMaxSize = 0;
                recordOffset++;
            }
        }

        if (totalDelta !== 0) {
            this._setContentSize((curr) => curr + totalDelta);
        }

        if (anchorDelta !== 0 && scrollOffset > 0 && this._isScrollingBackwards) {
            viewport.scrollByOffset(anchorDelta);
            this._ignoredScrollOffset = viewport.getScrollOffset();
        }

        if (totalDelta < 0) {
            _scheduleAsapTask(this._updateTask);
        }
    });

    get startIndex(): number { return this._startIndex(); }

    get renderCount(): number { return this._renderCount(); }

    get renderOffset(): number { return this._renderOffset(); }

    get contentSize(): number { return this._contentSize(); }

    constructor(options: EstimatedRecordSizeStrategyOptions) {
        this._estimatedSize = Math.max(20, Math.trunc(options.estimatedSize));

        if (getOwner()) {
            createRenderEffect(() => {
                let recordLength = options.recordLength;
                let bufferPx = options.bufferPx;

                isDev && _assertIsNumber(
                    bufferPx,
                    'estimatedRecordSizeStrategy({ bufferPx }): Invalid argument! Expected the \'bufferPx\' property to be a number.'
                ) && _assertIsNotNaN(
                    bufferPx,
                    'estimatedRecordSizeStrategy({ bufferPx }): Invalid argument! NaN is not supported.'
                ) && _assertIsFiniteNumber(
                    bufferPx,
                    'estimatedRecordSizeStrategy({ bufferPx }): Invalid argument! Infinite numbers are not supported.'
                ) && _assertIsNumber(
                    recordLength,
                    'estimatedRecordSizeStrategy({ recordLength }): Invalid argument! Expected the \'recordLength\' property to be a number.'
                ) && _assertIsNotNaN(
                    recordLength,
                    'estimatedRecordSizeStrategy({ recordLength }): Invalid argument! NaN is not supported.'
                ) && _assertIsFiniteNumber(
                    recordLength,
                    'estimatedRecordSizeStrategy({ recordLength }): Invalid argument! Infinite numbers are not supported.'
                );

                recordLength = Math.max(1, Math.trunc(options.recordLength));
                bufferPx = Math.max(100, Math.trunc(options.bufferPx));

                if (this._recordLength !== recordLength) {
                    this._recordLength = recordLength;
                    this._sizes.length = 0;
                    this._recalculateContentSize = true;
                    if (this._viewport) { _scheduleAsapTask(this._updateTask); }
                }
                if (this._bufferPx !== bufferPx) {
                    this._bufferPx = bufferPx;
                    if (this._viewport) { _scheduleAsapTask(this._updateTask); }
                }
            })
        } else {
            this._recordLength = Math.max(1, Math.trunc(options.recordLength));
            this._bufferPx = Math.max(100, Math.trunc(options.bufferPx));
        }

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

    attach(options: VirtualScrollAttachOptions): void {
        isDev && _assertIsFalsy(
            this._viewport,
            'VirtualScrollStrategy.attach(): The strategy can only by attached once!'
        ) && _assertAttachArgumentsAreCorrect(options);
        
        const { viewport, container, orientation, dataLength, elementFilter } = options;

        this._container = container;
        this._orientation = orientation;
        this._dataLength = dataLength;
        this._elementFilter = elementFilter;
        this._isVertical = orientation.startsWith('vertical');
        
        this._viewport =
            viewport instanceof Window ?
            new _WindowViewport(viewport, container, orientation, this._scheduleScrollTask, this._handleResize) :
            new _ElementViewport(viewport, container, orientation, this._scheduleScrollTask, this._handleResize);

        this._viewportWidth = this._viewport.getWidth();
        this._viewportHeight = this._viewport.getHeight();
        this._containerCrossSize = this._isVertical ? this._container.clientWidth : this._container.clientHeight;

        const resizeObserverTrigger = this._resizeObserverTrigger = document.createElement('div');

        resizeObserverTrigger.style.position = 'fixed';
        resizeObserverTrigger.style.top = '0';
        resizeObserverTrigger.style.left = '0';
        resizeObserverTrigger.style.width = '1px';
        resizeObserverTrigger.style.height = '1px';
        resizeObserverTrigger.style.visibility = 'hidden';
        resizeObserverTrigger.style.pointerEvents = 'none';
        resizeObserverTrigger.style.contain = 'strict';

        document.body.appendChild(resizeObserverTrigger);
        this._resizeObserver.observe(resizeObserverTrigger);
        this._newlyObserved = true;
        
        _scheduleAsapTask(this._updateTask);

        this._scrollOffset = this._viewport.getScrollOffset();
    }

    detach(): void {
        this._sizes.length = 0;
        this._ignoredScrollOffset = -1;
        this._viewport.dispose();
        this._viewport = null!;
        this._container = null!;
        this._elementFilter = undefined;
        this._isScrollingBackwards = false;
        this._resizeObserver.disconnect();
        this._resizeObserverTrigger.remove();
        this._resizeObserverTrigger = null!;
        _cancelTask(this._updateTask);
        _cancelTask(this._scrollTask);
        _cancelTask(this._correctionTask);
    }

    onDataLengthChanged(length: number): void {
        isDev && _assertOnDataLengthChangedArgumentIsCorrect(length);
        if (this._viewport == null) { return; }
        const prevLength = this._dataLength;
        this._dataLength = length;
        const prevRecordCount = Math.ceil(prevLength / this._recordLength);
        const newRecordCount = Math.ceil(length / this._recordLength);

        if (prevRecordCount < newRecordCount) {
            if (untrack(this._contentSize) < this._viewport.getViewportSize() + this._bufferPx * 2) {
                this._recalculateContentSize = true;
                _scheduleAsapTask(this._updateTask);
            } else {
                this._setContentSize((curr) => curr + (newRecordCount - prevRecordCount) * this._estimatedSize);
            }
        } else {
            this._sizes.length = newRecordCount;
            this._recalculateContentSize = true;
            _scheduleAsapTask(this._updateTask);
        }
    }

    onDomContentChanged(): void {
        if (this._viewport == null) { return; }
        if (this._isResizePhase) {
            if (this._isScrollingBackwards) {
                _scheduleAsapTask(this._correctionTask);
            } else {
                _scheduleImmediateTask(this._correctionTask);
            }
        } else {
            this._newlyObserved = false;
            const triggerStyles = this._resizeObserverTrigger.style;
            triggerStyles.width = triggerStyles.width === '1px' ? '2px': '1px';
        }
    }

    onDomContentResized(): void {
        if (this._viewport === null) { return; }
        _scheduleAsapTask(this._correctionTask);
    }

    private _getItemSize(item: Element, containerRect: DOMRect, currentPos: number): number {
        const itemRect = item.getBoundingClientRect();

        switch (this._orientation) {
            case 'verticalTtb':
                return (itemRect.bottom - containerRect.top) - currentPos;
            case 'verticalBtt':
                return (containerRect.bottom - itemRect.top) - currentPos;
            case 'horizontalLtr':
                return (itemRect.right - containerRect.left) - currentPos;
            case 'horizontalRtl':
                return (containerRect.right - itemRect.left) - currentPos;
        }
    }

    private _scheduleScrollTask = () => _scheduleAnimationFrameTask(this._scrollTask);

    private _handleResize = () => {
        const newViewportWidth = this._viewport.getWidth();
        const newViewportHeight = this._viewport.getHeight();
        const newContainerCrossSize = this._isVertical ? this._container.clientWidth : this._container.clientHeight;

        if (this._containerCrossSize !== newContainerCrossSize) {
            this._containerCrossSize = newContainerCrossSize;
            _scheduleAsapTask(this._updateTask);
        }

        if (this._viewportWidth !== newViewportWidth) {
            this._viewportWidth = newViewportWidth;
            _scheduleAsapTask(this._updateTask);
        }

        if (this._viewportHeight !== newViewportHeight) {
            this._viewportHeight = newViewportHeight;
            _scheduleAsapTask(this._updateTask);
        }
    }

}

export function estimatedItemSizeStrategy(estimatedSize: number, bufferPx: number): VirtualScrollStrategy {
    if (__IS_SERVER__) { return _noopVirtualScrollStrategy; }

    if (isDev) {
        untrack(() => {
            _assertIsNumber(
                estimatedSize,
                'estimatedItemSizeStrategy(): Invalid first argument! Expected a number.'
            );
            _assertIsNotNaN(
                estimatedSize,
                'estimatedItemSizeStrategy(): Invalid first argument! NaN is not supported.'
            );
            _assertIsFiniteNumber(
                estimatedSize,
                'estimatedItemSizeStrategy(): Invalid first argument! Infinite numbers are not supported.'
            );
            _assertIsNumber(
                bufferPx,
                'estimatedItemSizeStrategy(): Invalid second argument! Expected a number.'
            );
            _assertIsNotNaN(
                bufferPx,
                'estimatedItemSizeStrategy(): Invalid second argument! NaN is not supported.'
            );
            _assertIsFiniteNumber(
                bufferPx,
                'estimatedItemSizeStrategy(): Invalid second argument! Infinite numbers are not supported.'
            );
        })
    }

    return runWithOwner(null, () => new _EstimatedRecordSizeStrategy({ estimatedSize, bufferPx, recordLength: 1 }))!;
}

export function estimatedRecordSizeStrategy(options: EstimatedRecordSizeStrategyOptions): VirtualScrollStrategy {
    if (__IS_SERVER__) { return _noopVirtualScrollStrategy; }

    if (isDev) {
        untrack(() => {
            _assertIsObjectExcludingArray(
                options,
                'estimatedRecordSizeStrategy(): Invalid argument! Expected a non-array object.'
            );
            _assertIsNumber(
                options.estimatedSize,
                'estimatedRecordSizeStrategy({ estimatedSize }): Invalid argument! Expected the \'estimatedSize\' property to be a number.'
            );
            _assertIsNotNaN(
                options.estimatedSize,
                'estimatedRecordSizeStrategy({ estimatedSize }): Invalid argument! NaN is not supported.'
            );
            _assertIsFiniteNumber(
                options.estimatedSize,
                'estimatedRecordSizeStrategy({ estimatedSize }): Invalid argument! Infinite numbers are not supported.'
            );
            _assertIsNumber(
                options.bufferPx,
                'estimatedRecordSizeStrategy({ bufferPx }): Invalid argument! Expected the \'bufferPx\' property to be a number.'
            );
            _assertIsNotNaN(
                options.bufferPx,
                'estimatedRecordSizeStrategy({ bufferPx }): Invalid argument! NaN is not supported.'
            );
            _assertIsFiniteNumber(
                options.bufferPx,
                'estimatedRecordSizeStrategy({ bufferPx }): Invalid argument! Infinite numbers are not supported.'
            );
            _assertIsNumber(
                options.recordLength,
                'estimatedRecordSizeStrategy({ recordLength }): Invalid argument! Expected the \'recordLength\' property to be a number.'
            );
            _assertIsNotNaN(
                options.recordLength,
                'estimatedRecordSizeStrategy({ recordLength }): Invalid argument! NaN is not supported.'
            );
            _assertIsFiniteNumber(
                options.recordLength,
                'estimatedRecordSizeStrategy({ recordLength }): Invalid argument! Infinite numbers are not supported.'
            );
        });
    }

    return new _EstimatedRecordSizeStrategy(options);
}

/** @internal */
export class _FixedRecordSizeStrategy implements VirtualScrollStrategy {
    private _viewport: _Viewport = null!;
    private _container: Element = null!;
    private _dataLength = 0;
    private _expectedRecordSize!: number;
    private _bufferPx!: number;
    private _recordLength!: number;
    private _scrollOffset = 0;
    private _viewportWidth = 0;
    private _viewportHeight = 0;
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
        const recordLength = this._recordLength;
        const expectedRecordSize = this._expectedRecordSize;
        const recordCount = Math.ceil(dataLength / recordLength);
        const currentStartIndex = untrack(this._startIndex);
        const currentRenderCount = untrack(this._renderCount);

        const newContentSize = recordCount * expectedRecordSize;
        const newStartRecord = recordCount === 0
            ? 0
            : Math.min(recordCount - 1, Math.floor(offsetStart / expectedRecordSize));
        const newEndRecord = recordCount === 0
            ? 0
            : Math.min(recordCount, Math.ceil(offsetEnd / expectedRecordSize));

        const newRenderOffset = newStartRecord * expectedRecordSize;
        const newStartIndex = newStartRecord * recordLength;
        const newRenderCount = recordCount === 0
            ? 0
            : Math.min(
                Math.max(0, dataLength - newStartIndex),
                Math.max(1, newEndRecord - newStartRecord) * recordLength
            );

        if (newStartIndex >= currentStartIndex && newStartIndex + newRenderCount <= currentStartIndex + currentRenderCount) {
            batch(() => {
                this._viewportWidth = this._viewport.getWidth();
                this._viewportHeight = this._viewport.getHeight();
                this._setContentSize(newContentSize);
                if (newStartIndex === currentStartIndex) {
                    this._setRenderOffset(newRenderOffset);
                }
            });
            return;
        }

        batch(() => {
            this._viewportWidth = this._viewport.getWidth();
            this._viewportHeight = this._viewport.getHeight();
            this._setContentSize(newContentSize);
            this._setRenderOffset(newRenderOffset);
            this._setStartIndex(newStartIndex);
            this._setRenderCount(newRenderCount);
        });
    });

    private _scrollTask = _createTaskObject(() => {
        const currentOffset = this._viewport.getScrollOffset();
        if (Math.abs(this._scrollOffset - currentOffset) >= 1) {
            this._scrollOffset = currentOffset;
            _scheduleAsapTask(this._updateTask);
        }
    });

    constructor(options: FixedRecordSizeStrategyOptions) {
        if (getOwner()) {
            createRenderEffect(() => {
                let expectedRecordSize = options.expectedRecordSize;
                let recordLength = options.recordLength;
                let bufferPx = options.bufferPx;

                isDev && _assertIsNumber(
                    expectedRecordSize,
                    'fixedRecordSizeStrategy({ expectedRecordSize }): Invalid argument! Expected the \'expectedRecordSize\' property to be a number.'
                ) && _assertIsNotNaN(
                    expectedRecordSize,
                    'fixedRecordSizeStrategy({ expectedRecordSize }): Invalid argument! NaN is not supported.'
                ) && _assertIsFiniteNumber(
                    expectedRecordSize,
                    'fixedRecordSizeStrategy({ expectedRecordSize }): Invalid argument! Infinite numbers are not supported.'
                ) && _assertIsNumber(
                    bufferPx,
                    'fixedRecordSizeStrategy({ bufferPx }): Invalid argument! Expected the \'bufferPx\' property to be a number.'
                ) && _assertIsNotNaN(
                    bufferPx,
                    'fixedRecordSizeStrategy({ bufferPx }): Invalid argument! NaN is not supported.'
                ) && _assertIsFiniteNumber(
                    bufferPx,
                    'fixedRecordSizeStrategy({ bufferPx }): Invalid argument! Infinite numbers are not supported.'
                ) && _assertIsNumber(
                    recordLength,
                    'fixedRecordSizeStrategy({ recordLength }): Invalid argument! Expected the \'recordLength\' property to be a number.'
                ) && _assertIsNotNaN(
                    recordLength,
                    'fixedRecordSizeStrategy({ recordLength }): Invalid argument! NaN is not supported.'
                ) && _assertIsFiniteNumber(
                    recordLength,
                    'fixedRecordSizeStrategy({ recordLength }): Invalid argument! Infinite numbers are not supported.'
                );

                expectedRecordSize = Math.max(1, Math.trunc(options.expectedRecordSize));
                recordLength = Math.max(1, Math.trunc(options.recordLength));
                bufferPx = Math.max(100, Math.trunc(options.bufferPx));

                if (this._expectedRecordSize !== expectedRecordSize) {
                    this._expectedRecordSize = expectedRecordSize;
                    if (this._viewport) { _scheduleAsapTask(this._updateTask); }
                }
                if (this._recordLength !== recordLength) {
                    this._recordLength = recordLength;
                    if (this._viewport) { _scheduleAsapTask(this._updateTask); }
                }
                if (this._bufferPx !== bufferPx) {
                    this._bufferPx = bufferPx;
                    if (this._viewport) { _scheduleAsapTask(this._updateTask); }
                }
            });
        } else {
            this._expectedRecordSize = Math.max(1, Math.trunc(options.expectedRecordSize));
            this._recordLength = Math.max(1, Math.trunc(options.recordLength));
            this._bufferPx = Math.max(100, Math.trunc(options.bufferPx));
        }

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

    get startIndex(): number { return this._startIndex(); }

    get renderCount(): number { return this._renderCount(); }

    get renderOffset(): number { return this._renderOffset(); }

    get contentSize(): number { return this._contentSize(); }

    attach(options: VirtualScrollAttachOptions): void {
        isDev && _assertIsFalsy(
            this._viewport,
            'VirtualScrollStrategy.attach(): The strategy can only be attached once!'
        ) && _assertAttachArgumentsAreCorrect(options);

        const { viewport, container, orientation, dataLength } = options;

        this._container = container;
        this._dataLength = dataLength;

        this._viewport =
            viewport instanceof Window ?
            new _WindowViewport(viewport, container, orientation, this._scheduleScrollTask, this._handleResize) :
            new _ElementViewport(viewport, container, orientation, this._scheduleScrollTask, this._handleResize);

        this._viewportWidth = this._viewport.getWidth();
        this._viewportHeight = this._viewport.getHeight();

        _scheduleAsapTask(this._updateTask);

        this._scrollOffset = this._viewport.getScrollOffset();
    }

    detach(): void {
        this._viewport.dispose();
        this._viewport = null!;
        this._container = null!;
        _cancelTask(this._updateTask);
        _cancelTask(this._scrollTask);
    }

    onDataLengthChanged(length: number): void {
        isDev && _assertOnDataLengthChangedArgumentIsCorrect(length);
        if (this._viewport == null) { return; }
        const prevLength = this._dataLength;
        this._dataLength = length;
        const prevRecordCount = Math.ceil(prevLength / this._recordLength);
        const newRecordCount = Math.ceil(length / this._recordLength);

        if (prevRecordCount < newRecordCount) {
            if (untrack(this._contentSize) < this._viewport.getViewportSize() + this._bufferPx * 2) {
                _scheduleAsapTask(this._updateTask);
            } else {
                this._setContentSize(newRecordCount * this._expectedRecordSize);
            }
        } else {
            _scheduleAsapTask(this._updateTask);
        }
    }

    onDomContentChanged(): void { /* Noop */ }

    onDomContentResized():  void { /* Noop */ }

    private _scheduleScrollTask = () => _scheduleAnimationFrameTask(this._scrollTask);

    private _handleResize = () => {
        const newViewportWidth = this._viewport.getWidth();
        const newViewportHeight = this._viewport.getHeight();

        if (this._viewportWidth !== newViewportWidth || this._viewportHeight !== newViewportHeight) {
            this._viewportWidth = newViewportWidth;
            this._viewportHeight = newViewportHeight;
            _scheduleAsapTask(this._updateTask);
        }
    };
}

export function fixedItemSizeStrategy(expectedItemSize: number, bufferPx: number): VirtualScrollStrategy {
    if (isDev) {
        untrack(() => {
            _assertIsNumber(
                expectedItemSize,
                'fixedItemSizeStrategy(): Invalid first argument! Expected the \'expectedItemSize\' property to be a number.'
            );
            _assertIsNotNaN(
                expectedItemSize,
                'fixedItemSizeStrategy(): Invalid first argument! NaN is not supported.'
            );
            _assertIsFiniteNumber(
                expectedItemSize,
                'fixedItemSizeStrategy(): Invalid first argument! Infinite numbers are not supported.'
            );
            _assertIsTrue(
                expectedItemSize >= 1,
                'fixedItemSizeStrategy(): Invalid first argument! Expected a number bigger then zero.'
            )
            _assertIsNumber(
                bufferPx,
                'fixedItemSizeStrategy(): Invalid second argument! Expected the \'bufferPx\' property to be a number or undefined.'
            );
            _assertIsNotNaN(
                bufferPx,
                'fixedItemSizeStrategy(): Invalid second argument! NaN is not supported.'
            );
            _assertIsFiniteNumber(
                bufferPx,
                'fixedItemSizeStrategy(): Invalid second argument! Infinite numbers are not supported.'
            );
        });
    }

    return new _FixedRecordSizeStrategy({
        expectedRecordSize: expectedItemSize,
        bufferPx,
        recordLength: 1,
    });
}

export function fixedRecordSizeStrategy(options: FixedRecordSizeStrategyOptions): VirtualScrollStrategy {
    if (isDev) {
        untrack(() => {
            _assertIsObjectExcludingArray(
                options,
                'fixedRecordSizeStrategy(): Invalid argument! Expected a non-array object.'
            );
            _assertIsNumber(
                options.expectedRecordSize,
                'fixedRecordSizeStrategy({ expectedRecordSize }): Invalid argument! Expected the \'expectedRecordSize\' property to be a number.'
            );
            _assertIsNotNaN(
                options.expectedRecordSize,
                'fixedRecordSizeStrategy({ expectedRecordSize }): Invalid argument! NaN is not supported.'
            );
            _assertIsFiniteNumber(
                options.expectedRecordSize,
                'fixedRecordSizeStrategy({ expectedRecordSize }): Invalid argument! Infinite numbers are not supported.'
            );
            _assertIsTrue(
                options.expectedRecordSize >= 1,
                'fixedRecordSizeStrategy({ expectedRecordSize }): Invalid argument! Expected a number bigger then zero.'
            )
            _assertIsNumber(
                options.recordLength,
                'fixedRecordSizeStrategy({ recordLength }): Invalid argument! Expected the \'recordLength\' property to be a number.'
            );
            _assertIsNotNaN(
                options.recordLength,
                'fixedRecordSizeStrategy({ recordLength }): Invalid argument! NaN is not supported.'
            );
            _assertIsFiniteNumber(
                options.recordLength,
                'fixedRecordSizeStrategy({ recordLength }): Invalid argument! Infinite numbers are not supported.'
            );

            _assertIsNumber(
                options.bufferPx,
                'fixedRecordSizeStrategy({ bufferPx }): Invalid argument! Expected the \'bufferPx\' property to be a number or undefined.'
            );
            _assertIsNotNaN(
                options.bufferPx,
                'fixedRecordSizeStrategy({ bufferPx }): Invalid argument! NaN is not supported.'
            );
            _assertIsFiniteNumber(
                options.bufferPx,
                'fixedRecordSizeStrategy({ bufferPx }): Invalid argument! Infinite numbers are not supported.'
            );
        });
    }

    return new _FixedRecordSizeStrategy({
        get expectedRecordSize() { return options.expectedRecordSize; },
        get bufferPx() { return options.bufferPx; },
        get recordLength() { return options.recordLength; },
    });
}