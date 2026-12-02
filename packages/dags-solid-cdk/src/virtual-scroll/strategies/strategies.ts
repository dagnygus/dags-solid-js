import { Accessor, batch, createRenderEffect, createSignal, getListener, getOwner, runWithOwner, Setter, untrack } from "solid-js";
import { ScrollToIndexOptions, VirtualScrollAttachOptions, VirtualScrollOrientation, VirtualScrollStrategy } from "../virtual-scroll";
import { getBttScrollAxisType, getRtlScrollAxisType, normalizePassiveListenerOptions } from "../../platform/platform";
import { _cancelTask, _createTaskObject, _scheduleAnimationFrameTask, _scheduleAsapTask, _scheduleImmediateTask, _scheduleMeasureTask, _Task } from "../../internals/schedulers";
import { isDev } from "solid-js/web";
import { _assertIsArray, _assertIsElement, _assertIsFalsy, _assertIsFiniteNumber, _assertIsNotNaN, _assertIsNumber, _assertIsObjectExcludingArray, _assertIsOneOf, _assertIsOptionalBoolean, _assertIsOptionalFunction, _assertIsTrue } from "../../internals/common-assertions";

interface _Viewport {
    getScrollOffset(): number;
    addScrollOffset(delta: number): void;
    scrollToOffset(offset: number, behavior?: ScrollBehavior): void;
    scrollByOffset(delta: number, behavior?: ScrollBehavior): void;
    getViewportSize(): number;
    getWidth(): number
    getHeight(): number;
    getTop(): number;
    getBottom(): number;
    getLeft(): number;
    getRight(): number;
    dispose(): void;
}

export interface VirtualScrollStrategyBaseOptions {
    bufferPx: number;
    expectedRecordLength: number;
}

export interface EstimatedRecordSizeStrategyOptions extends VirtualScrollStrategyBaseOptions {
    estimatedSize: number;
    includeEndOffset?: boolean;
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
        ) && _assertIsTrue(
            options.container !== document.body && options.container !== document.documentElement,
            'VirtualScrollStrategy.attach({ container }): Using document.body or document.documentElement as the virtual scroll container is not supported. ' +
            'Wrap the virtualized items in a dedicated container element (e.g., <div> or <ul>).'
        )
    );
}

function _assertScrollArgumentsAreValid(caller: Function, offset: number, behavior?: ScrollBehavior): true {
    const methodName = caller.name.replace(/^bound /, '');
    return (
        _assertIsNumber(
            offset,
            `VirtualScrollViewportController.${methodName}(): Invalid first argument! Expected a number.`
        ) &&
        _assertIsNotNaN(
            offset,
            `VirtualScrollViewportController.${methodName}(): Invalid first argument! NaN is not supported.`
        ) &&
        _assertIsFiniteNumber(
            offset,
            `VirtualScrollViewportController.${methodName}(): Invalid first argument! Infinite numbers are not supported.`
        ) &&
        (behavior == null || _assertIsOneOf(
            behavior,
            ['auto', 'instant', 'smooth'],
            `VirtualScrollViewportController.${methodName}(): Invalid second argument! Expected one of the following values: 'auto', 'instant', 'smooth' or nothing.`
        ))
    );
}

function _assertScrollToIndexArgumentsAreValid(index: number, options?: ScrollToIndexOptions): true {
    return (
        _assertIsNumber(
            index,
            'VirtualScrollViewportController.scrollToIndex(): Invalid first argument! Expected a number.'
        ) &&
        _assertIsNotNaN(
            index,
            'VirtualScrollViewportController.scrollToIndex(): Invalid first argument! NaN is not supported.'
        ) &&
        _assertIsFiniteNumber(
            index,
            'VirtualScrollViewportController.scrollToIndex(): Invalid first argument! Infinite numbers are not supported.'
        ) &&
        (options == null || (
            _assertIsObjectExcludingArray(
                options,
                'VirtualScrollViewportController.scrollToIndex(): Invalid second argument! Expected a non-array object or nothing.'
            ) &&
            (options.align == null || _assertIsOneOf(
                options.align,
                ['start', 'center', 'end', 'auto'],
                'VirtualScrollViewportController.scrollToIndex({ align }): Invalid argument! Expected one of the following values: \'start\', \'center\', \'end\', \'auto\' or nothing.'
            )) &&
            (options.behavior == null || _assertIsOneOf(
                options.behavior,
                ['auto', 'instant', 'smooth'],
                'VirtualScrollViewportController.scrollToIndex({ behavior }): Invalid argument! Expected one of the following values: \'auto\', \'instant\', \'smooth\' or nothing.'
            )) &&
            (options.offset == null || (
                _assertIsNumber(
                    options.offset,
                    'VirtualScrollViewportController.scrollToIndex({ offset }): Invalid argument! Expected a number or nothing.'
                ) &&
                _assertIsNotNaN(
                    options.offset,
                    'VirtualScrollViewportController.scrollToIndex({ offset }): Invalid argument! NaN is not supported.'
                ) &&
                _assertIsFiniteNumber(
                    options.offset,
                    'VirtualScrollViewportController.scrollToIndex({ offset }): Invalid argument! Infinite numbers are not supported.'
                )
            ))
        ))
    );
}

function _assertScrollBehaviorIsValid(caller: Function, behavior?: ScrollBehavior): true {
    const methodName = caller.name.replace(/^bound /, '');
    return (
        behavior == null || _assertIsOneOf(
            behavior,
            ['auto', 'instant', 'smooth'],
            `VirtualScrollViewportController.${methodName}(): Invalid argument! Expected one of the following values: 'auto', 'instant', 'smooth' or nothing.`
        )
    );
}

function _assertIndexIsValid(caller: Function, index: number): true {
    const methodName = caller.name.replace(/^bound /, '');
    return (
        _assertIsNumber(
            index,
            `VirtualScrollViewportController.${methodName}(): Invalid argument! Expected a number.`
        ) &&
        _assertIsNotNaN(
            index,
            `VirtualScrollViewportController.${methodName}(): Invalid argument! NaN is not supported.`
        ) &&
        _assertIsFiniteNumber(
            index,
            `VirtualScrollViewportController.${methodName}(): Invalid argument! Infinite numbers are not supported.`
        )
    );
}

function _assertOnDataLengthChangedArgumentIsCorrect(dataLength: number): true {
    return (
        _assertIsNumber(
            dataLength,
            'VirtualScrollStrategy.onDataLengthChanged(): Invalid argument! Expected a number.'
        ) && _assertIsNotNaN(
            dataLength,
            'VirtualScrollStrategy.onDataLengthChanged(): Invalid argument! NaN is not supported.'
        ) && _assertIsFiniteNumber(
            dataLength,
            'VirtualScrollStrategy.onDataLengthChanged(): Invalid argument! Infinite numbers are not supported.'
        )
    );
}

class _ElementViewport implements _Viewport {
    private _eventOptions = normalizePassiveListenerOptions({ passive: true });
    private _observer: ResizeObserver;

    constructor(
        private _target: Element,
        private _container: Element,
        private _orientation: VirtualScrollOrientation,
        private _onScroll: () => void,
        onResize: (resizePhase: boolean) => void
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
                onResize(true);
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

    addScrollOffset(delta: number): void {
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

    scrollToOffset(offset: number, behavior?: ScrollBehavior): void {
        const target = this._target;
        switch (this._orientation) {
            case 'verticalTtb':
                target.scrollTo({ top: offset, behavior });
                break;
            case 'verticalBtt':
                switch (getBttScrollAxisType()) {
                    case 'negated':
                        target.scrollTo({ top: -offset, behavior });
                        break;
                    case 'normal': {
                        const maxScroll = target.scrollHeight - target.clientHeight;
                        target.scrollTo({ top: maxScroll - offset, behavior });
                        break;
                    }
                }
                break;
            case 'horizontalLtr':
                target.scrollTo({ left: offset, behavior });
                break;
            case 'horizontalRtl':
                switch (getRtlScrollAxisType()) {
                    case 'negated':
                        target.scrollTo({ left: -offset, behavior });
                        break;
                    case 'inverted':
                        target.scrollTo({ left: offset, behavior });
                        break;
                    case 'normal': {
                        const maxScroll = target.scrollWidth - target.clientWidth;
                        target.scrollTo({ left: maxScroll - offset, behavior });
                        break;
                    }
                }
                break;
        }
    }

    scrollByOffset(delta: number, behavior?: ScrollBehavior): void {
        const target = this._target;
        switch (this._orientation) {
            case 'verticalTtb':
                target.scrollBy({ top: delta, behavior });
                break;
            case 'verticalBtt':
                target.scrollBy({ top: -delta, behavior });
                break;
            case 'horizontalLtr':
                target.scrollBy({ left: delta, behavior });
                break;
            case 'horizontalRtl':
                switch (getRtlScrollAxisType()) {
                    case 'inverted':
                        target.scrollBy({ left: delta, behavior });
                        break;
                    case 'negated':
                    case 'normal':
                        target.scrollBy({ left: -delta, behavior });
                        break;
                }
                break;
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

    getTop(): number {
        return this._target.getBoundingClientRect().top;
    }
    getBottom(): number {
        return this._target.getBoundingClientRect().bottom;
    }
    getLeft(): number {
        return this._target.getBoundingClientRect().left;
    }
    getRight(): number {
        return this._target.getBoundingClientRect().right;
    }

    dispose() {
        this._target.removeEventListener('scroll', this._onScroll, this._eventOptions);
        this._observer.disconnect();
    }
}

/** @internal */
class _WindowViewport implements _Viewport {
    private _eventOptions = normalizePassiveListenerOptions({ passive: true });
    private _observer: ResizeObserver;
    private _windowOnResize: () => void;

    constructor(
        private _target: Window,
        private _container: Element,
        private _orientation: VirtualScrollOrientation,
        private _onScroll: () => void,
        onResize: (resizePhase: boolean) => void
    ) {
        this._windowOnResize = onResize.bind(null, false);
        _target.addEventListener('scroll', _onScroll, this._eventOptions);
        _target.addEventListener('resize', this._windowOnResize, this._eventOptions);
        let newlyObserved = true;
        this._observer = new ResizeObserver(() => {
            if (newlyObserved) {
                newlyObserved = false;
                return;
            }
            onResize(true);
        });
        this._observer.observe(_container);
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

    addScrollOffset(delta: number): void {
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

    scrollToOffset(offset: number, behavior?: ScrollBehavior): void {
        switch (this._orientation) {
            case 'verticalTtb':
                window.scrollTo({ top: offset, behavior });
                break;
            case 'verticalBtt':
                switch (getBttScrollAxisType()) {
                    case 'negated':
                        window.scrollTo({ top: -offset, behavior });
                        break;
                    case 'normal': {
                        const doc = document.documentElement;
                        const maxScroll = doc.scrollHeight - doc.clientHeight;
                        window.scrollTo({ top: maxScroll - offset, behavior });
                        break;
                    }
                }
                break;
            case 'horizontalLtr':
                window.scrollTo({ left: offset, behavior });
                break;
            case 'horizontalRtl':
                switch (getRtlScrollAxisType()) {
                    case 'negated':
                        window.scrollTo({ left: -offset, behavior });
                        break;
                    case 'inverted':
                        window.scrollTo({ left: offset, behavior });
                        break;
                    case 'normal': {
                        const doc = document.documentElement;
                        const maxScroll = doc.scrollWidth - doc.clientWidth;
                        window.scrollTo({ left: maxScroll - offset, behavior });
                        break;
                    }
                }
                break;
        }
    }

    scrollByOffset(delta: number, behavior?: ScrollBehavior): void {
        switch (this._orientation) {
            case 'verticalTtb':
                window.scrollBy({ top: delta, behavior });
                break;
            case 'verticalBtt':
                window.scrollBy({ top: -delta, behavior });
                break;
            case 'horizontalLtr':
                window.scrollBy({ left: delta, behavior });
                break;
            case 'horizontalRtl':
                switch (getRtlScrollAxisType()) {
                    case 'inverted':
                        window.scrollBy({ left: delta, behavior });
                        break;
                    case 'negated':
                    case 'normal':
                        window.scrollBy({ left: -delta, behavior });
                        break;
                }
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

    getTop(): number {
        return 0;
    }

    getBottom(): number {
        return this._target.innerHeight;
    }

    getLeft(): number {
        return 0;
    }

    getRight(): number {
        return this._target.innerWidth;
    }

    dispose() {
        this._target.removeEventListener('scroll', this._onScroll, this._eventOptions);
        this._target.removeEventListener('resize', this._windowOnResize, this._eventOptions);
        this._observer.disconnect();
    }
}

/** @internal */
export const _noopVirtualScrollStrategy: VirtualScrollStrategy = {

    get startIndex() { return 0 },

    get renderCount() { return 0 },

    get renderOffset() { return 0 },

    get contentSize() { return 0 },

    get fullyScrollable() { return false },

    attach(): void { /* Noop */ },

    detach(): void { /* Noop */ },

    onDataLengthChanged(): void { /* Noop */ },

    onDomContentChanged(): void { /* Noop */ },

    onDomContentResized(): void { /* Noop */ },

    scrollToOffset(): void { /* Noop */ },

    scrollByOffset(): void { /* Noop */ },

    scrollToIndex(): void { /* Noop */ },

    scrollToStart(): void { /* Noop */ },

    scrollToEnd(): void { /* Noop */ },

    getItemOffset(): number | undefined { return undefined },

    isIndexReachable(): boolean { return false },

}

/** @internal */
export class _EstimatedRecordSizeStrategy implements VirtualScrollStrategy {
    private _viewport: _Viewport = null!;
    private _orientation!: VirtualScrollOrientation;
    private _container: Element = null!;
    private _resizeObserverTrigger: HTMLElement = null!;
    private _triggerActivated = false;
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
    private _includeEndOffset = false;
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
    private _scrollingBackEndTask = _createTaskObject(() => { this._isScrollingBackwards = false; });
    private _updateContentSizeTasks: _Task[] = [];
    private _resizeObserver = new ResizeObserver(() => {
        if (this._newlyObserved) {
            this._newlyObserved = false;
            return;
        }
        this._triggerActivated = false;
        this._enterResizePhase();
        _scheduleAsapTask(this._correctionTask);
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
            newRenderOffset = Math.max(0, currentPos - (sizes[newStartRecord] ?? estimatedSize));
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
                    if (this._isResizePhase) {
                        const task = _createTaskObject(() => {
                            this._updateContentSizeTasks.shift();
                            this._setContentSize(newContentSize);
                        });
                        this._updateContentSizeTasks.push(task);
                        _scheduleImmediateTask(task);
                    } else {
                        this._setContentSize(newContentSize);
                    }
                }
                if (newStartIndex === currentStartIndex) {
                    this._setRenderOffset(newRenderOffset);
                }
            });
            return;
        }

        batch(() => {
            if (recalculateContentSize) {
                if (this._isResizePhase) {
                    const task = _createTaskObject(() => {
                        this._updateContentSizeTasks.shift();
                        this._setContentSize(newContentSize);
                    });
                    this._updateContentSizeTasks.push(task);
                    _scheduleImmediateTask(task);
                } else {
                    this._setContentSize(newContentSize);
                }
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
            _scheduleImmediateTask(this._scrollingBackEndTask);
        }
    });
    private _correctionTask = _createTaskObject(() => {
        const elementFilter = this._elementFilter;
        const container = this._container;
        const elements: Element[] = [];
        const children = container.children;
        const startIndex = untrack(this._startIndex);

        for (const child of children) {
            if (!elementFilter || elementFilter(child)) {
                elements.push(child);
            }
        }

        if (isDev) {
            const renderCount = untrack(this._renderCount);
            const expectedCount = Math.min(Math.max(0, this._dataLength - startIndex), renderCount);
            _assertIsTrue(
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

        const isAtEnd = startIndex + length >= this._dataLength;
        const lastRecordStart = isAtEnd && this._includeEndOffset
            ? length - ((length % recordLength) || recordLength)
            : length;
        const containerStyle = isAtEnd ? getComputedStyle(container) : null;

        let totalDelta = 0;
        let anchorDelta = 0;
        let currentPos = renderOffset;
        let recordMaxSize = 0;
        let recordOffset = 0;

        for (let i = 0; i < length; i++) {
            let childSize = this._getItemSize(elements[i], containerRect, currentPos);

            if (i >= lastRecordStart) {
                childSize += this._getChildEndMargin(getComputedStyle(elements[i]));
            }

            if (childSize > recordMaxSize) {
                recordMaxSize = childSize;
            }

            if ((i + 1) % recordLength === 0 || (i === length - 1 && isAtEnd)) {
                if (i === length - 1 && lastRecordStart < length) {
                    recordMaxSize += this._getContainerEndBox(containerStyle!);
                }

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
            if (this._isResizePhase) {
                const task = _createTaskObject(() => {
                    this._updateContentSizeTasks.shift();
                    this._setContentSize((curr) => curr + totalDelta);
                });
                this._updateContentSizeTasks.push(task);
                _scheduleImmediateTask(task);
            } else {
                this._setContentSize((curr) => curr + totalDelta);
            }
        }

        if (anchorDelta !== 0 && scrollOffset > 0 && this._isScrollingBackwards) {
            viewport.addScrollOffset(anchorDelta);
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

    get fullyScrollable(): boolean { return false; }

    constructor(options: EstimatedRecordSizeStrategyOptions) {
        this._estimatedSize = Math.max(20, Math.trunc(untrack(() => options.estimatedSize)));

        if (getOwner()) {
            createRenderEffect(() => {
                let recordLength = options.expectedRecordLength;
                let bufferPx = options.bufferPx;
                let includeEndOffset = options.includeEndOffset;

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
                ) && _assertIsOptionalBoolean(
                    includeEndOffset,
                    'estimatedRecordSizeStrategy({ includeEndOffset }): Invalid argument! Expected the \'includeEndOffset\' property to be a boolean or nothing.'
                );

                recordLength = Math.max(1, Math.trunc(options.expectedRecordLength));
                bufferPx = Math.max(100, Math.trunc(options.bufferPx));
                includeEndOffset = includeEndOffset || false;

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
                if (this._includeEndOffset !== includeEndOffset) {
                    this._includeEndOffset = includeEndOffset;
                    const lastIndex = Math.ceil(this._dataLength / this._recordLength) - 1;
                    if (lastIndex >= 0 && lastIndex < this._sizes.length && this._sizes[lastIndex] != null) {
                        const prevSize = this._sizes[lastIndex];
                        this._sizes[lastIndex] = undefined!;
                        if (this._viewport) {
                            this._setContentSize((curr) => curr - (prevSize - this._estimatedSize));
                        }
                    }
                    this.onDomContentChanged();
                }
            });
        } else {
            this._recordLength = Math.max(1, Math.trunc(options.expectedRecordLength));
            this._bufferPx = Math.max(100, Math.trunc(options.bufferPx));
            this._includeEndOffset = Boolean(options.includeEndOffset);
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
            'VirtualScrollStrategy.attach(): The strategy can only be attached once!'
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
        if (this._viewport == null) { return; }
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
        this._isResizePhase = false;
        this._triggerActivated = false;
        _cancelTask(this._updateTask);
        _cancelTask(this._scrollTask);
        _cancelTask(this._correctionTask);
        _cancelTask(this._resizePhaseEndedTask);
        _cancelTask(this._scrollingBackEndTask);

        const updateContentSizeTasks = this._updateContentSizeTasks

        while (updateContentSizeTasks.length) {
            _cancelTask(updateContentSizeTasks.shift()!);
        }
    }

    onDataLengthChanged(length: number): void {
        isDev && _assertOnDataLengthChangedArgumentIsCorrect(length);
        if (this._viewport == null || this._dataLength === length) { return; }

        const prevLength = this._dataLength;
        this._dataLength = length;
        const prevRecordCount = Math.ceil(prevLength / this._recordLength);
        const newRecordCount = Math.ceil(length / this._recordLength);

        if (prevRecordCount < newRecordCount) {
            if (this._includeEndOffset && prevRecordCount > 0 && prevRecordCount - 1 < this._sizes.length) {
                this._sizes[prevRecordCount - 1] = undefined!;
            }
            if (untrack(this._contentSize) < this._viewport.getViewportSize() + this._bufferPx * 2) {
                this._recalculateContentSize = true;
                _scheduleAsapTask(this._updateTask);
            } else {
                this._setContentSize((curr) => curr + (newRecordCount - prevRecordCount) * this._estimatedSize);
            }
        } else {
            const shouldInvalidateLastRecord = this._includeEndOffset || prevRecordCount === newRecordCount;
            const targetLength =
                shouldInvalidateLastRecord && newRecordCount > 0
                    ? newRecordCount - 1 : newRecordCount;
            if (this._sizes.length > targetLength) {
                this._sizes.length = targetLength;
            }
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
        } else if (!this._triggerActivated) {
            this._triggerActivated = true;
            this._newlyObserved = false;
            const triggerStyles = this._resizeObserverTrigger.style;
            triggerStyles.width = triggerStyles.width === '1px' ? '2px': '1px';
        }
    }

    onDomContentResized(): void {
        if (this._viewport === null) { return; }
        this._enterResizePhase();
        _scheduleAsapTask(this._correctionTask);
    }

    scrollToOffset(offset: number, behavior?: ScrollBehavior): void {
        isDev && _assertScrollArgumentsAreValid(this.scrollToOffset, offset, behavior);
        this._viewport?.scrollToOffset(offset, behavior);
    }

    scrollByOffset(delta: number, behavior?: ScrollBehavior): void {
        isDev && _assertScrollArgumentsAreValid(this.scrollByOffset, delta, behavior);
        this._viewport?.scrollByOffset(delta, behavior);
    }

    scrollToIndex(index: number, options?: ScrollToIndexOptions): void {
        isDev && _assertScrollToIndexArgumentsAreValid(index, options);
        if (this._viewport == null) { return; }

        const child = this._getRenderedChild(index);
        if (!child) {
            if (isDev) {
                if (index < 0 || index >= this._dataLength) {
                    console.error(`VirtualScrollViewportController.scrollToIndex(${index}): Index is out of bounds.`);
                } else {
                    console.error(`VirtualScrollViewportController.scrollToIndex(${index}): Index is currently not reachable.`);
                }
            }
            return;
        }

        const childRect = child.getBoundingClientRect();
        let itemOffset: number;
        let itemSize: number;

        switch (this._orientation) {
            case 'verticalTtb':
                itemOffset = childRect.top - this._viewport.getTop();
                itemSize = childRect.height;
                break;
            case 'verticalBtt':
                itemOffset = this._viewport.getBottom() - childRect.bottom;
                itemSize = childRect.height;
                break;
            case 'horizontalLtr':
                itemOffset = childRect.left - this._viewport.getLeft();
                itemSize = childRect.width;
                break;
            case 'horizontalRtl':
                itemOffset = this._viewport.getRight() - childRect.right;
                itemSize = childRect.width;
                break;
        }

        const align = options?.align ?? 'start';
        const behavior = options?.behavior;
        const extraOffset = options?.offset ?? 0;
        const viewportSize = this._viewport.getViewportSize();
        let delta: number;

        switch (align) {
            case 'start':
                delta = itemOffset;
                break;
            case 'center':
                delta = itemOffset - (viewportSize - itemSize) / 2;
                break;
            case 'end':
                delta = itemOffset - (viewportSize - itemSize);
                break;
            case 'auto':
                if (itemOffset < 0) {
                    delta = itemOffset;
                } else if (itemOffset + itemSize > viewportSize) {
                    delta = itemOffset + itemSize - viewportSize;
                } else {
                    delta = 0;
                }
                break;
        }

        this._viewport.scrollByOffset(delta + extraOffset, behavior);
    }

    scrollToStart(behavior?: ScrollBehavior): void {
        isDev && _assertScrollBehaviorIsValid(this.scrollToStart, behavior);
        if (this._viewport == null) { return; }

        const containerRect = this._container.getBoundingClientRect();
        let delta: number;

        switch (this._orientation) {
            case 'verticalTtb':
                delta = containerRect.top - this._viewport.getTop();
                break;
            case 'verticalBtt':
                delta = this._viewport.getBottom() - containerRect.bottom;
                break;
            case 'horizontalLtr':
                delta = containerRect.left - this._viewport.getLeft();
                break;
            case 'horizontalRtl':
                delta = this._viewport.getRight() - containerRect.right;
                break;
        }

        this._viewport.scrollByOffset(delta, behavior);
    }

    scrollToEnd(behavior?: ScrollBehavior): void {
        isDev && _assertScrollBehaviorIsValid(this.scrollToEnd, behavior);
        if (this._viewport == null) { return; }
        const startIndex = untrack(this._startIndex);
        const renderCount = untrack(this._renderCount);

        if (startIndex + renderCount < this._dataLength) {
            isDev && console.error(
                'VirtualScrollViewportController.scrollToEnd(): Cannot scroll to the end because the end of the list is not currently rendered.'
            );
            return;
        }

        const containerRect = this._container.getBoundingClientRect();
        const viewportSize = this._viewport.getViewportSize();
        let delta: number;

        switch (this._orientation) {
            case 'verticalTtb':
                delta = (containerRect.bottom - this._viewport.getTop()) - viewportSize;
                break;
            case 'verticalBtt':
                delta = (this._viewport.getBottom() - containerRect.top) - viewportSize;
                break;
            case 'horizontalLtr':
                delta = (containerRect.right - this._viewport.getLeft()) - viewportSize;
                break;
            case 'horizontalRtl':
                delta = (this._viewport.getRight() - containerRect.left) - viewportSize;
                break;
        }

        this._viewport.scrollByOffset(delta, behavior);
    }

    getItemOffset(index: number): number | undefined {
        isDev && _assertIndexIsValid(this.getItemOffset, index);
        const child = this._getRenderedChild(index);
        if (!child) {
            return undefined;
        }
        const childRect = child.getBoundingClientRect();

        switch (this._orientation) {
            case 'verticalTtb':
                return childRect.top - this._viewport.getTop();
            case 'verticalBtt':
                return this._viewport.getBottom() - childRect.bottom;
            case 'horizontalLtr':
                return childRect.left - this._viewport.getLeft();
            case 'horizontalRtl':
                return this._viewport.getRight() - childRect.right;
        }
    }

    isIndexReachable(index: number): boolean {
        isDev && _assertIndexIsValid(this.isIndexReachable, index);
        if (this._viewport == null || !Number.isFinite(index) || index < 0 || index >= this._dataLength) {
            return false;
        }
        const renderCount = untrack(this._renderCount);
        if (renderCount === 0) {
            return false;
        }
        const recordLength = this._recordLength;
        const startIndex = untrack(this._startIndex);
        const targetRecord = Math.floor(Math.trunc(index) / recordLength);
        const startRecord = Math.floor(startIndex / recordLength);
        const endRecord = Math.floor((startIndex + renderCount - 1) / recordLength);

        return targetRecord >= startRecord && targetRecord <= endRecord;
    }

    private _getRenderedChild(index: number): Element | null {
        if (!this.isIndexReachable(index)) {
            return null;
        }
        const childIndex = Math.trunc(index) - untrack(this._startIndex);
        const elementFilter = this._elementFilter;
        const children = this._container.children;

        if (!elementFilter) {
            return children[childIndex];
        }

        let current = 0;
        for (const child of children) {
            if (elementFilter(child)) {
                if (current === childIndex) {
                    return child;
                }
                current++;
            }
        }
        return null;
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

    private _enterResizePhase(): void {
        this._isResizePhase = true;
        _scheduleImmediateTask(this._resizePhaseEndedTask);
    }

    private _scheduleScrollTask = () => _scheduleAnimationFrameTask(this._scrollTask);

    private _handleResize = (resizePhase: boolean) => {
        if (resizePhase) {
            this._enterResizePhase();
        }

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

    private _getChildEndMargin(elementStyle: CSSStyleDeclaration): number {
        switch (this._orientation) {
            case 'verticalTtb':
                return parseFloat(elementStyle.marginBottom) || 0;
            case 'verticalBtt':
                return parseFloat(elementStyle.marginTop) || 0;
            case 'horizontalLtr':
                return parseFloat(elementStyle.marginRight) || 0;
            case 'horizontalRtl':
                return parseFloat(elementStyle.marginLeft) || 0;
        }
    }

    private _getContainerEndBox(containerStyle: CSSStyleDeclaration): number {
        if (containerStyle.boxSizing !== 'border-box') {
            return 0;
        }
        switch (this._orientation) {
            case 'verticalTtb':
                return (parseFloat(containerStyle.paddingBottom) || 0) + (parseFloat(containerStyle.borderBottomWidth) || 0);
            case 'verticalBtt':
                return (parseFloat(containerStyle.paddingTop) || 0) + (parseFloat(containerStyle.borderTopWidth) || 0);
            case 'horizontalLtr':
                return (parseFloat(containerStyle.paddingRight) || 0) + (parseFloat(containerStyle.borderRightWidth) || 0);
            case 'horizontalRtl':
                return (parseFloat(containerStyle.paddingLeft) || 0) + (parseFloat(containerStyle.borderLeftWidth) || 0);
        }
    }
}

export function estimatedItemSizeStrategy(estimatedSize: number, bufferPx: number, includeEndOffset?: boolean): VirtualScrollStrategy {
    if (__IS_SERVER__) { return _noopVirtualScrollStrategy; }

    isDev && _assertIsNumber(
        estimatedSize,
        'estimatedItemSizeStrategy(): Invalid first argument! Expected a number.'
    ) &&  _assertIsNotNaN(
        estimatedSize,
        'estimatedItemSizeStrategy(): Invalid first argument! NaN is not supported.'
    ) && _assertIsFiniteNumber(
        estimatedSize,
        'estimatedItemSizeStrategy(): Invalid first argument! Infinite numbers are not supported.'
    ) && _assertIsNumber(
        bufferPx,
        'estimatedItemSizeStrategy(): Invalid second argument! Expected a number.'
    ) && _assertIsNotNaN(
        bufferPx,
        'estimatedItemSizeStrategy(): Invalid second argument! NaN is not supported.'
    ) && _assertIsFiniteNumber(
        bufferPx,
        'estimatedItemSizeStrategy(): Invalid second argument! Infinite numbers are not supported.'
    ) && _assertIsOptionalBoolean(
        includeEndOffset,
        'estimatedItemSizeStrategy(): Invalid third argument! Expected a boolean or nothing.'
    );;

    return runWithOwner(null, () => new _EstimatedRecordSizeStrategy({ estimatedSize, bufferPx, expectedRecordLength: 1 }))!;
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
                options.expectedRecordLength,
                'estimatedRecordSizeStrategy({ expectedRecordLength }): Invalid argument! Expected the \'expectedRecordLength\' property to be a number.'
            );
            _assertIsNotNaN(
                options.expectedRecordLength,
                'estimatedRecordSizeStrategy({ expectedRecordLength }): Invalid argument! NaN is not supported.'
            );
            _assertIsFiniteNumber(
                options.expectedRecordLength,
                'estimatedRecordSizeStrategy({ expectedRecordLength }): Invalid argument! Infinite numbers are not supported.'
            );
            _assertIsOptionalBoolean(
                untrack(() => options.includeEndOffset),
                'estimatedRecordSizeStrategy({ includeEndOffset }): Invalid argument! Expected the \'includeEndOffset\' property to be a boolean or nothing.'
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
    private _elementFilter: (element: Element) => boolean = null!;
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

    get fullyScrollable(): boolean { return true; };

    get startIndex(): number { return this._startIndex(); }

    get renderCount(): number { return this._renderCount(); }

    get renderOffset(): number { return this._renderOffset(); }

    get contentSize(): number { return this._contentSize(); }

    constructor(options: FixedRecordSizeStrategyOptions) {
        if (getOwner()) {
            createRenderEffect(() => {
                let expectedRecordSize = options.expectedRecordSize;
                let recordLength = options.expectedRecordLength;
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
                recordLength = Math.max(1, Math.trunc(options.expectedRecordLength));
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
            this._recordLength = Math.max(1, Math.trunc(options.expectedRecordLength));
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
            'VirtualScrollStrategy.attach(): The strategy can only be attached once!'
        ) && _assertAttachArgumentsAreCorrect(options);

        const { viewport, container, orientation, dataLength, elementFilter } = options;

        this._container = isDev ? container : null!;
        this._elementFilter = isDev ? (elementFilter || (() => true)): null!;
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
        if (this._viewport == null) { return; }
        this._viewport.dispose();
        this._viewport = null!;
        this._container = null!;
        this._elementFilter = null!;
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

    onDomContentChanged(): void {
        if (isDev && this._container) {
            const children = this._container.children;
            const elementFilter = this._elementFilter;
            const expectedCount = untrack(this._renderCount);
            let count = 0;
            for (const child of children) {
                if (elementFilter(child)) { count++ }
            }

            if (untrack(this._renderCount) !== count) {
                throw new Error(`VirtualScrollStrategy.onDomContentChanged(): DOM mismatch! Expected ${expectedCount} rendered elements, got ${count}.`);
            }
        }
    }

    onDomContentResized():  void { /* Noop */ }

    scrollToOffset(offset: number, behavior?: ScrollBehavior): void {
        isDev && _assertScrollArgumentsAreValid(this.scrollToOffset, offset, behavior);
        if (this._viewport == null) { return; }

        const maxScroll = Math.max(0, untrack(this._contentSize) - this._viewport.getViewportSize());
        const clampedOffset = Math.max(0, Math.min(maxScroll, offset));

        this._viewport.scrollToOffset(clampedOffset, behavior);
        // if (behavior !== 'smooth') {
        //     this._scrollOffset = this._viewport.getScrollOffset();
        //     _scheduleAsapTask(this._updateTask);
        // }
    }

    scrollByOffset(delta: number, behavior?: ScrollBehavior): void {
        isDev && _assertScrollArgumentsAreValid(this.scrollByOffset, delta, behavior);
        if (this._viewport == null) { return; }

        this._viewport.scrollByOffset(delta, behavior);
        // if (behavior !== 'smooth') {
        //     this._scrollOffset = this._viewport.getScrollOffset();
        //     _scheduleAsapTask(this._updateTask);
        // }
    }

    scrollToIndex(index: number, options?: ScrollToIndexOptions): void {
        isDev && _assertScrollToIndexArgumentsAreValid(index, options);
        if (this._viewport == null) { return; }

        const normalizedIndex = Math.trunc(index);
        if (normalizedIndex < 0 || normalizedIndex >= this._dataLength) {
            if (isDev) {
                console.error(
                    `VirtualScrollViewportController.scrollToIndex(${normalizedIndex}): Index is out of bounds.`
                );
            }
            return;
        }

        const recordIndex = Math.floor(normalizedIndex / this._recordLength);
        const recordSize = this._expectedRecordSize;
        const recordStart = recordIndex * recordSize;
        const recordEnd = recordStart + recordSize;
        const viewportSize = this._viewport.getViewportSize();
        const currentScroll = this._viewport.getScrollOffset();
        const align = options?.align ?? 'start';
        const extraOffset = options?.offset ?? 0;

        let targetOffset: number;
        switch (align) {
            case 'start':
                targetOffset = recordStart;
                break;
            case 'center':
                targetOffset = recordStart - (viewportSize - recordSize) / 2;
                break;
            case 'end':
                targetOffset = recordEnd - viewportSize;
                break;
            case 'auto':
                if (recordStart < currentScroll) {
                    targetOffset = recordStart;
                } else if (recordEnd > currentScroll + viewportSize) {
                    targetOffset = recordEnd - viewportSize;
                } else {
                    targetOffset = currentScroll;
                }
                break;
        }

        targetOffset += extraOffset;
        const maxScroll = Math.max(0, untrack(this._contentSize) - viewportSize);
        const clampedOffset = Math.max(0, Math.min(maxScroll, targetOffset));

        this._viewport.scrollByOffset(clampedOffset - currentScroll, options?.behavior);
        // if (options?.behavior !== 'smooth') {
        //     this._scrollOffset = this._viewport.getScrollOffset();
        //     _scheduleAsapTask(this._updateTask);
        // }
    }

    scrollToStart(behavior?: ScrollBehavior): void {
        isDev && _assertScrollBehaviorIsValid(this.scrollToStart, behavior);
        if (this._viewport == null) { return; }

        const currentScroll = this._viewport.getScrollOffset();
        this._viewport.scrollByOffset(-currentScroll, behavior);
        if (behavior !== 'smooth') {
            this._scrollOffset = this._viewport.getScrollOffset();
            _scheduleAsapTask(this._updateTask);
        }
    }

    scrollToEnd(behavior?: ScrollBehavior): void {
        isDev && _assertScrollBehaviorIsValid(this.scrollToEnd, behavior);
        if (this._viewport == null) { return; }

        const currentScroll = this._viewport.getScrollOffset();
        const maxScroll = Math.max(0, untrack(this._contentSize) - this._viewport.getViewportSize());
        this._viewport.scrollByOffset(maxScroll - currentScroll, behavior);
        if (behavior !== 'smooth') {
            this._scrollOffset = this._viewport.getScrollOffset();
            _scheduleAsapTask(this._updateTask);
        }
    }

    getItemOffset(index: number): number | undefined {
        isDev && _assertIndexIsValid(this.getItemOffset, index);
        if (this._viewport == null) { return undefined; }

        const normalizedIndex = Math.trunc(index);
        if (normalizedIndex < 0 || normalizedIndex >= this._dataLength) {
            return undefined;
        }

        const recordIndex = Math.floor(normalizedIndex / this._recordLength);
        return recordIndex * this._expectedRecordSize - this._viewport.getScrollOffset();
    }

    isIndexReachable(index: number): boolean {
        isDev && _assertIndexIsValid(this.isIndexReachable, index);
        if (this._viewport == null) { return false; }

        const normalizedIndex = Math.trunc(index);
        return normalizedIndex >= 0 && normalizedIndex < this._dataLength;
    }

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
                'fixedItemSizeStrategy(): Invalid first argument! Expected a number.'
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
                'fixedItemSizeStrategy(): Invalid second argument! Expected a number.'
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
        expectedRecordLength: 1,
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
                options.expectedRecordLength,
                'fixedRecordSizeStrategy({ expectedRecordLength }): Invalid argument! Expected the \'expectedRecordLength\' property to be a number.'
            );
            _assertIsNotNaN(
                options.expectedRecordLength,
                'fixedRecordSizeStrategy({ expectedRecordLength }): Invalid argument! NaN is not supported.'
            );
            _assertIsFiniteNumber(
                options.expectedRecordLength,
                'fixedRecordSizeStrategy({ expectedRecordLength }): Invalid argument! Infinite numbers are not supported.'
            );
            _assertIsNumber(
                options.bufferPx,
                'fixedRecordSizeStrategy({ bufferPx }): Invalid argument! Expected the \'bufferPx\' property to be a number.'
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
        get expectedRecordLength() { return options.expectedRecordLength; },
    });
}