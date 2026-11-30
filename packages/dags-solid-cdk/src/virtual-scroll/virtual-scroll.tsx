import { Accessor, createContext, createEffect, createRenderEffect, createSignal, For, JSX, onCleanup, onMount, sharedConfig, Show, splitProps, untrack, useContext } from "solid-js";
import { createStore, reconcile } from "solid-js/store";
import { _cancelTask, _createTaskObject, _scheduleAnimationFrameTask, _scheduleAsapTask } from "../internals/schedulers";
import { Dynamic, isDev } from "solid-js/web";
import { _assertIsArray, _assertIsElement, _assertIsFalsy, _assertIsFunction, _assertIsInOwningContext, _assertIsNotInHydrationContext, _assertIsObjectExcludingArray, _assertIsOneOf, _assertIsOptionalFunction, _assertIsOptionalString, _assertIsString, _assertIsTrue, _assertIsTruthy } from "../internals/common-assertions";

export type VirtualScrollOrientation = 'verticalTtb' | 'verticalBtt' | 'horizontalRtl' | 'horizontalLtr';

/**
 * Properties accepted by the {@link VirtualFor} component.
 *
 * Configures the data source, item rendering function, virtualization strategy,
 * scroll orientation, and optional server-side or container layout behavior.
 */
export interface VirtualForProps<T extends readonly any[],  U extends JSX.Element, V extends JSX.Element> {

    /**
     * A reference or callback function that receives the {@link VirtualScrollViewportController}
     * instance once the virtual scroll container is mounted, enabling imperative scrolling
     * (e.g. {@link VirtualScrollViewportController.scrollToIndex}) and item position queries.
     *
     * @example
     * ```tsx
     * let controller!: VirtualScrollViewportController;
     *
     * <VirtualFor each={items()} strategy={strategy} ref={controller}>
     *   {(item) => <div>{item}</div>}
     * </VirtualFor>
     * ```
     */
    ref?: VirtualScrollViewportController | ((controller: VirtualScrollViewportController) => void);

    /**
     * The array of items to virtualize and render.
     *
     * Changes to the array contents or length are reactively tracked and
     * synchronized with the underlying virtualization strategy.
     */
    each: T;

    /**
     * A render function invoked for each item within the currently visible slice.
     *
     * Receives the item value and a reactive accessor representing the item's
     * index within the rendered slice (rather than its absolute index in {@link each}).
     *
     * @param item The data item to render.
     * @param index A reactive accessor returning the item's current index within the rendered slice.
     * @returns The JSX element representing the rendered item.
     */
    children: (item: T[number], index: Accessor<number>) => U;

    /**
     * The virtualization strategy responsible for calculating the visible range,
     * content size, and render offset.
     */
    strategy: VirtualScrollStrategy;

    /**
     * Fallback content rendered during server-side rendering and before client-side
     * hydration completes.
     *
     * Once hydration finishes on the client, this fallback is replaced by the
     * virtualized list container.
     */
    serverFallback?: V;

    /**
     * Optional property name used to uniquely identify items when reconciling
     * the rendered data slice.
     *
     * Providing a key preserves item references and corresponding DOM nodes across
     * scroll shifts when items move between positions in the rendered window.
     */
    key?: string

    /**
     * The scroll axis and layout direction used by the virtualized container.
     *
     * Determines both the default flex direction applied to the container and how
     * the strategy measures item positions relative to the viewport.
     *
     * @default 'verticalTtb'
     */
    orientation?: VirtualScrollOrientation;

    /**
     * Optional callback invoked once when the container mounts, allowing custom
     * layout configuration of the container and expander elements.
     *
     * When provided, this callback overrides the default flexbox layout styles
     * applied by {@link VirtualFor}, making it suitable for custom layouts such as
     * CSS Grid.
     *
     * @param container The outer container element managed by {@link VirtualFor}.
     * @param expander The spacer element sized according to the strategy's render offset.
     */
    containerSetup?: (container: HTMLDivElement, expander: HTMLDivElement) => void;
}

/**
 * Options passed to {@link VirtualScrollStrategy.attach} when attaching a
 * virtualization strategy to a container and viewport.
 *
 * Provides the DOM references, scroll orientation, initial item count, and
 * optional element filtering logic required by the strategy to perform
 * measurements and range calculations.
 */
export interface VirtualScrollAttachOptions {

    /**
     * The scrollable viewport element, or the global {@link Window} object
     * when no enclosing {@link VirtualScrollViewport} is present.
     */
    viewport: Window | Element;

    /**
     * The container element whose child elements represent the rendered
     * virtualized items.
     * 
     * @remarks
     * Must not be `document.body` or `document.documentElement`.
     */
    container: Element;

    /**
     * The scroll axis and layout direction used to interpret scroll offsets,
     * viewport bounds, and item measurements.
     */
    orientation: VirtualScrollOrientation;

    /**
     * The initial total number of items in the virtualized data source at the
     * time the strategy is attached.
     */
    dataLength: number;

    /**
     * Optional predicate used to distinguish rendered item elements from
     * auxiliary elements inside {@link container} (such as spacer or expander
     * elements).
     *
     * When provided, only child elements for which this function returns `true`
     * are treated as virtualized items during measurement.
     *
     * @param element A direct child element of {@link container}.
     * @returns `true` if the element represents a virtualized item; otherwise `false`.
     */
    elementFilter?: (element: Element) => boolean;
}

/**
 * Specifies how an item should be aligned within the viewport when scrolling to its index.
 *
 * - `'start'`: Aligns the start edge of the item with the start edge of the viewport.
 * - `'center'`: Centers the item within the viewport.
 * - `'end'`: Aligns the end edge of the item with the end edge of the viewport.
 * - `'auto'`: Scrolls the minimum distance required to bring the item into view. Does nothing if the item is already fully visible.
 */
export type ScrollAlignment = 'start' | 'center' | 'end' | 'auto';

/**
 * Configuration options for {@link VirtualScrollViewportController.scrollToIndex}.
 */
export interface ScrollToIndexOptions {
    /**
     * Defines how the target item is aligned inside the viewport.
     *
     * @defaultValue `'start'`
     */
    align?: ScrollAlignment;

    /**
     * Controls whether the scroll happens instantaneously or smoothly.
     *
     * @defaultValue `'auto'`
     */
    behavior?: ScrollBehavior;

    /**
     * Additional pixel offset applied to the calculated scroll target.
     * Useful for compensating for sticky headers or fixed overlays.
     *
     * @defaultValue `0`
     */
    offset?: number;
}

/**
 * Provides imperative scrolling and item-position querying capabilities for a virtualized scroll container.
 */
export interface VirtualScrollViewportController {
    /**
     * Indicates whether the strategy can deterministically calculate offsets and scroll directly
     * to any arbitrary index across the entire dataset.
     *
     * - `true`: All items have known or computable positions (e.g., fixed-size strategies);
     *   {@link scrollToIndex} and {@link scrollToEnd} work for any valid index.
     * - `false`: Item sizes are measured dynamically on render (e.g., estimated-size strategies);
     *   {@link scrollToIndex} and {@link scrollToEnd} only operate on currently reachable (rendered) items.
     */
    readonly fullyScrollable: boolean;

    /**
     * Scrolls the viewport to an absolute offset in pixels along the main scroll axis,
     * measured from the start edge of the scroll axis (orientation-aware).
     *
     * @param offset - Target scroll offset in pixels.
     * @param behavior - Optional scroll animation behavior (`'auto'`, `'instant'`, or `'smooth'`).
     */
    scrollToOffset(offset: number, behavior?: ScrollBehavior): void;

    /**
     * Scrolls the viewport by a relative pixel delta along the main scroll axis
     * (positive values scroll forward toward the end; negative values scroll backward toward the start).
     *
     * @param delta - Relative scroll distance in pixels.
     * @param behavior - Optional scroll animation behavior (`'auto'`, `'instant'`, or `'smooth'`).
     */
    scrollByOffset(delta: number, behavior?: ScrollBehavior): void;

    /**
     * Scrolls the viewport to bring the item at the specified data index into view.
     *
     * @remarks
     * When {@link fullyScrollable} is `false`, calling this method with an index for which
     * {@link isIndexReachable} returns `false` is a no-op (and logs an error in development mode).
     *
     * @param index - Zero-based index of the target item in the dataset.
     * @param options - Optional alignment, scroll behavior, and pixel offset adjustments.
     */
    scrollToIndex(index: number, options?: ScrollToIndexOptions): void;

    /**
     * Scrolls the viewport to the very beginning of the scroll axis (offset `0`).
     *
     * @param behavior - Optional scroll animation behavior (`'auto'`, `'instant'`, or `'smooth'`).
     */
    scrollToStart(behavior?: ScrollBehavior): void;

    /**
     * Scrolls the viewport to the very end of the virtualized content.
     *
     * @remarks
     * When {@link fullyScrollable} is `false`, this method only succeeds if the end of the dataset
     * is currently rendered; otherwise it is a no-op (and logs an error in development mode).
     *
     * @param behavior - Optional scroll animation behavior (`'auto'`, `'instant'`, or `'smooth'`).
     */
    scrollToEnd(behavior?: ScrollBehavior): void;

    /**
     * Returns the pixel offset of the item at the specified index relative to the start of the
     * scrollable viewport, or `undefined` if the index is out of bounds or not currently reachable.
     *
     * @param index - Zero-based index of the target item in the dataset.
     * @returns The item's start offset in pixels, or `undefined` if unavailable.
     */
    getItemOffset(index: number): number | undefined;

    /**
     * Checks whether the item at the specified index can currently be queried via {@link getItemOffset}
     * and targeted via {@link scrollToIndex}.
     *
     * @param index - Zero-based index of the target item in the dataset.
     * @returns `true` if the item is valid and reachable; otherwise `false`.
     */
    isIndexReachable(index: number): boolean;
}

/**
 * Defines the contract for a virtualization strategy used by {@link useVirtualScroll}
 * and {@link VirtualFor}.
 *
 * A strategy calculates which slice of items should be rendered based on the
 * viewport bounds, scroll position, container placement, and item dimensions.
 * It exposes reactive state describing the visible window and total scrollable
 * content size, and reacts to lifecycle, data length, and DOM content changes.
 */
export interface VirtualScrollStrategy extends VirtualScrollViewportController {

    /**
     * The zero-based index of the first item that should currently be rendered.
     *
     * This property is read reactively by {@link useVirtualScroll} to slice the
     * source data array.
     */
    readonly startIndex: number;

    /**
     * The number of items starting from {@link startIndex} that should currently
     * be rendered.
     *
     * This property is read reactively by {@link useVirtualScroll} to determine
     * the length of the rendered slice.
     */
    readonly renderCount: number;

    /**
     * The offset, in pixels, before the first rendered item along the scroll axis.
     *
     * Typically applied to a spacer or expander element so that rendered items
     * appear at their expected visual positions within the scrollable container.
     */
    readonly renderOffset: number;

    /**
     * The total estimated or measured size, in pixels, of all items along the
     * scroll axis.
     *
     * Typically applied as the height or width of the container element so that
     * the viewport displays an accurate scrollbar range.
     */
    readonly contentSize: number;

    /**
     * Attaches the strategy to the given viewport and container elements and
     * begins tracking scroll and resize events.
     *
     * Invoked once after the container element has mounted to the DOM.
     *
     * @remarks
     * The `container` option must be a dedicated wrapper element and must not be
     * `document.body` or `document.documentElement`.
     *
     * @param options Configuration and DOM references required by the strategy.
     *
     * @throws {Error} In development mode, if the strategy is already attached or if
     * `options.container` is `document.body` or `document.documentElement`.
     */
    attach(options: VirtualScrollAttachOptions): void;

    /**
     * Detaches the strategy from the viewport and container, cleaning up any
     * event listeners, observers, or scheduled tasks.
     *
     * Invoked when the owning reactive scope is disposed.
     */
    detach(): void;

    /**
     * Notifies the strategy that the total number of items in the data source
     * has changed.
     *
     * @param length The updated total number of items in the data source.
     */
    onDataLengthChanged(length: number): void;

    /**
     * Notifies the strategy that child elements inside the container have been
     * added, removed.
     *
     * Strategies that rely on DOM measurements use this hook to measure newly
     * rendered items and adjust {@link contentSize}, {@link renderOffset}, or
     * scroll anchoring accordingly.
     */
    onDomContentChanged(): void;

    /**
     * Notifies the strategy that child elements inside the container have been
     * resized.
     *
     * Strategies that rely on DOM measurements use this hook to measure newly
     * rendered items and adjust {@link contentSize}, {@link renderOffset}, or
     * scroll anchoring accordingly.
     */
    onDomContentResized(): void;
}

/**
 * Options passed to {@link useVirtualScroll}.
 *
 * Configures the source data array, virtualization strategy, scroll orientation,
 * reconciliation key, and optional child element filtering logic.
 */
export interface UseVirtualScrollOptions<T> {

    /**
     * The array of items to virtualize.
     *
     * Changes to the array length are reactively tracked and forwarded to
     * {@link VirtualScrollStrategy.onDataLengthChanged}, while changes to the
     * visible range trigger slice reconciliation.
     */
    data: T[];

    /**
     * The virtualization strategy responsible for calculating the visible item
     * range, content size, and render offset.
     */
    strategy: VirtualScrollStrategy;

    /**
     * The scroll axis and layout direction used by the virtualized container.
     *
     * Forwarded to {@link VirtualScrollStrategy.attach} when the container mounts.
     *
     * @default 'verticalTtb'
     */
    orientation?: VirtualScrollOrientation;

    /**
     * Optional property name used to uniquely identify items when reconciling
     * {@link UseVirtualScrollResult.dataSlice}.
     *
     * When provided, items with matching key values retain their store object
     * references across scroll shifts and data updates.
     */
    key?: string;

    /**
     * Optional predicate used to filter direct child elements of the container
     * when observing DOM mutations and element resizes.
     *
     * Elements for which this function returns `false` (such as spacer or
     * expander elements) are ignored by the internal resize observer and are
     * excluded when notifying {@link VirtualScrollStrategy.onDomContentChanged}.
     * Forwarded to {@link VirtualScrollStrategy.attach}.
     *
     * @param element A direct child element of the virtualized container.
     * @returns `true` if the element represents a virtualized item; otherwise `false`.
     */
    elementFilter?: (element: Element) => boolean;
}

/**
 * Reactive virtualization state and container binding returned by {@link useVirtualScroll}.
 *
 * Exposes the visible item slice, layout measurements derived from the active
 * {@link VirtualScrollStrategy}, and a ref callback used to bind the host
 * container element.
 */
export interface UseVirtualScrollResult<T> {

    /**
     * The zero-based index of the first item currently included in {@link dataSlice}.
     *
     * Delegates reactively to {@link VirtualScrollStrategy.startIndex}.
     */
    readonly startIndex: number;

    /**
     * The number of items currently requested for rendering by the strategy.
     *
     * Delegates reactively to {@link VirtualScrollStrategy.renderCount}.
     */
    readonly renderCount: number;

    /**
     * The offset, in pixels, preceding the first rendered item along the scroll axis.
     *
     * Delegates reactively to {@link VirtualScrollStrategy.renderOffset}.
     */
    readonly renderOffset: number;

    /**
     * The total scrollable size, in pixels, of all items along the scroll axis.
     *
     * Delegates reactively to {@link VirtualScrollStrategy.contentSize}.
     */
    readonly contentSize: number;

    /**
     * A reactive store array containing the subset of source items from
     * {@link startIndex} to `startIndex + renderCount`.
     *
     * Updated automatically via store reconciliation whenever the visible range
     * or source data changes.
     */
    readonly dataSlice: T[];

    /**
     * Ref callback that must be attached to the container element housing the
     * virtualized child elements.
     *
     * Binds the container element for mutation observation and strategy
     * attachment when the owning component mounts.
     *
     * @remarks
     * The container element must be a dedicated wrapper element and must not be
     * `document.body` or `document.documentElement`.
     *
     * @param element The container DOM element.
     * @throws `Error` when `element` is not an {@link Element} instance.
     * @throws `Error` when `element` is `document.body` or `document.documentElement`.
     * @throws `Error` when the ref callback is invoked more than once.
     */
    containerRef: (element: ElementCSSInlineStyle) => void;
}

/**
 * Properties accepted by the {@link VirtualScrollViewport} component.
 *
 * Extends all native HTML/SVG attributes of the element specified by
 * {@link component}, allowing the viewport host element to be configured
 * with standard attributes, event handlers, styles, and refs.
 *
 */
export type VirtualScrollViewportProps<T extends keyof JSX.IntrinsicElements> = {

    /**
     * The intrinsic HTML or SVG element tag name used to render the viewport
     * container.
     *
     * @default 'div'
     */
    component?: T;
} & JSX.IntrinsicElements[T];

const _viewportContext = createContext<() => Element>();

function _assertIsVirtualScrollStrategy(target: any, errorMessagePrefix: string): true {
    if (
        typeof target.startIndex === 'number' &&
        typeof target.renderCount === 'number' &&
        typeof target.renderOffset === 'number' &&
        typeof target.contentSize === 'number' &&
        typeof target.fullyScrollable === 'boolean' &&
        typeof target.attach === 'function' &&
        typeof target.detach === 'function' &&
        typeof target.onDataLengthChanged === 'function' &&
        typeof target.onDomContentChanged === 'function' &&
        typeof target.onDomContentResized === 'function' &&
        typeof target.scrollToOffset === 'function' &&
        typeof target.scrollByOffset === 'function' &&
        typeof target.scrollToIndex === 'function' &&
        typeof target.scrollToStart === 'function' &&
        typeof target.scrollToEnd === 'function' &&
        typeof target.getItemOffset === 'function' &&
        typeof target.isIndexReachable === 'function'
    ) { return true; }

    throw new Error(`${errorMessagePrefix}: Invalid argument. The \'strategy\' property has an invalid shape.`)
}

/**
 * Creates a reactive virtual scroll controller bound to a host container element
 * and driven by a {@link VirtualScrollStrategy}.
 *
 * Connects the strategy to the enclosing {@link VirtualScrollViewport} (or the
 * global {@link Window} object when no viewport context is present), tracks
 * changes to the source data length, reconciles the visible {@link UseVirtualScrollResult.dataSlice},
 * and observes child mutations and element resizes inside the container.
 *
 * The returned {@link UseVirtualScrollResult.containerRef} callback must be
 * attached to a container element before the owning reactive scope finishes
 * mounting. Direct children of the container must be element nodes; non-empty
 * text nodes are not supported.
 *
 * @param options Configuration options including the data source and virtualization strategy.
 * @returns Reactive virtualization measurements, the visible data slice, and the container ref callback.
 * @throws `Error` when called in a server environment or during DOM hydration.
 * @throws `Error` when called outside an owning reactive root.
 * @throws `Error` when {@link UseVirtualScrollResult.containerRef} is not attached on mount.
 * @throws `Error` or when a non-empty text node is inserted into the container.
 */
export function useVirtualScroll<T>(options: UseVirtualScrollOptions<T>): UseVirtualScrollResult<T> {
    if (__IS_SERVER__) {
        throw new Error('useVirtualScroll(): This function cannot be called in server environment!')
    }

    if (isDev) {
        untrack(() => {
            _assertIsInOwningContext(
                useVirtualScroll
            );
            _assertIsNotInHydrationContext(
                'useVirtualScroll(): This function cannot be called during dom hydration!'
            );
            _assertIsObjectExcludingArray(
                options,
                'useVirtualScroll(): Invalid argument! Expected a non-array object.'
            );
            _assertIsArray(
                options.data,
                'useVirtualScroll({ data }): Invalid argument! Expected the \'data\' to be an array.'
            );
            _assertIsObjectExcludingArray(
                options.strategy,
                'useVirtualScroll({ strategy }): Invalid argument! Expected the \'strategy\' to be a non-array object.'
            );
            _assertIsVirtualScrollStrategy(
                options.strategy,
                'useVirtualScroll({ strategy })'
            );
            options.orientation != null && _assertIsOneOf(
                options.orientation,
                [ 'verticalTtb', 'verticalBtt', 'horizontalLtr', 'horizontalRtl' ],
                'useVirtualScroll(): Invalid argument. Expected the optional \'orientation\' property to be one of ' +
                'the following values: \'verticalTtb\', \'verticalBtt\', \'horizontalLtr\', \'horizontalRtl\'.'
            );
            _assertIsOptionalString(
                options.key,
                'useVirtualScroll({ key }): Invalid argument! Expected the \'key\' property to be a string or nothing.'
            );
            _assertIsOptionalFunction(
                options.elementFilter,
                'useVirtualScroll({ elementFilter }): Invalid argument! Expected the \'property\' property to be a function or nothing.'
            );

        });
    }

    const strategy = options.strategy;
    const orientation = options.orientation || 'verticalTtb';
    const [dataSlice, setDataSlice] = createStore<T[]>([]);
    const getKey = untrack.bind(null, () => options.key ? { key: options.key } : undefined) as any;
    const elementFilter = options.elementFilter || (() => true);
    const viewportGetter = useContext(_viewportContext)
    const newlyObserved = new WeakSet<Node>();
    const childrenObserverOptions: MutationObserverInit = { attributes: true, attributeFilter: ['style', 'class'] };
    const domChangedTask = _createTaskObject(strategy.onDomContentChanged.bind(strategy));
    const resizeObserver = new ResizeObserver((entries) => {
        let hasRealResize = false;
        for (const entry of entries) {
            if (newlyObserved.has(entry.target)) {
                newlyObserved.delete(entry.target);
            } else {
                hasRealResize = true;
            }
        }
        if (hasRealResize) {
            strategy.onDomContentResized();
        }
    });
    const containerObserver = new MutationObserver((records) => {
        let shouldSchedule = false
        for (const record of records) {
            const { addedNodes, removedNodes, attributeName, type } = record;
            
            if (type === 'attributes') {
                if (attributeName === 'style') {
                    const style = (container as any as ElementCSSInlineStyle).style;
                    const newGap = style.gap;
                    const newRowGap =  style.rowGap;
                    const newColumnGap = style.columnGap;

                    if (gap !== newGap || rowGap !== newRowGap || columnGap !== newColumnGap) {
                        gap = newGap;
                        rowGap = newRowGap;
                        columnGap = newColumnGap;
                        shouldSchedule = true
                    }
                } else {
                    shouldSchedule = true;
                }
            } else {
                let disconnected = false;
                if (removedNodes.length) {
                    childrenObserver.disconnect();
                    disconnected = true;
                }

                for (const node of removedNodes) {
                    if (node.nodeType === Node.ELEMENT_NODE && elementFilter(node as any)) {
                        resizeObserver.unobserve(node as any);
                        shouldSchedule = true;
                    }
                }
    
                for (const node of addedNodes) {
                    if (isDev && node.nodeType === Node.TEXT_NODE && (node as Text).data.trim()) {
                        throw new Error(
                            'useVirtualScroll(): Invalid container structure. The container can ' +
                            'only contain element nodes (text nodes and comments are not supported).'
                        );
                    }
                    if (node.nodeType === Node.ELEMENT_NODE && elementFilter(node as any)) {
                        newlyObserved.add(node);
                        resizeObserver.observe(node as any);
                        shouldSchedule = true;
                        if (disconnected) { continue; }
                        childrenObserver.observe(node, childrenObserverOptions);
                    }
                }

                if (disconnected) {
                    const children = container.children;
                    for (const child of children) {
                        if (elementFilter(child)) {
                            childrenObserver.observe(child, childrenObserverOptions);
                        }
                    }
                }
            }


        }

        if (shouldSchedule) {
            _scheduleAsapTask(domChangedTask);
        }
    });
    const childrenObserver = new MutationObserver(_scheduleAsapTask.bind(null, domChangedTask));

    let dataLength = options.data.length;
    let container!: Element;
    let gap: string;
    let rowGap: string;
    let columnGap: string;

    onMount(() => {
        if (!container) {
            throw new Error('useVirtualScroll().containerRef: The containerRef callback must be attached to a JSX element!');
        }
        const style = (container as any as ElementCSSInlineStyle).style;
        const viewport = viewportGetter?.() || window;
        const children = container.children;

        gap = style.gap;
        rowGap = style.rowGap;
        columnGap = style.columnGap;
        containerObserver.observe(container, { childList: true, attributes: true, attributeFilter: [ 'style', 'class' ] });

        for (const child of children) {
            if (elementFilter(child)) {
                childrenObserver.observe(child, childrenObserverOptions);
            }
        }

        strategy.attach({
            viewport,
            container,
            orientation,
            dataLength,
            elementFilter,
        });
    });

    createRenderEffect(() => {
        const start = strategy.startIndex;
        const end = start + strategy.renderCount;

        setDataSlice(reconcile(options.data.slice(start, end) as any, getKey()));
    });

    createEffect(() => {
        const length = options.data.length;
        if (dataLength !== length) {
            dataLength = length;
            untrack(() => strategy.onDataLengthChanged(dataLength));
        }
    });

    onCleanup(() => {
        strategy.detach();
        resizeObserver.disconnect();
        containerObserver.disconnect();
        childrenObserver.disconnect();
        _cancelTask(domChangedTask);
    });

    return {
        get startIndex() { return strategy.startIndex; },
        get renderCount() { return strategy.renderCount; },
        get renderOffset() { return strategy.renderOffset; },
        get contentSize() { return strategy.contentSize; },
        get dataSlice() { return dataSlice; },
        containerRef: (el) => {
            
            isDev && _assertIsElement(
                el,
                'useVirtualScroll().containerRef: Invalid argument! Expected an Element instance.'
            ) && _assertIsFalsy(
                container,
                'useVirtualScroll().containerRef: The containerRef callback can only be attached to a single element!'
            ) && _assertIsTruthy(
                el.style,
                'useVirtualScroll().containerRef: Invalid element! Expected an element supporting inline styles (such as HTMLElement or SVGElement).'
            ) && _assertIsTrue(
                el !== document.body && el !== document.documentElement,
                'useVirtualScroll(): Using document.body or document.documentElement as the virtual scroll container is not supported. ' +
                'Wrap the virtualized items in a dedicated container element (e.g., <div> or <ul>).'
            );

            container = el as any;
        }
    }
}

/**
 * Renders a scrollable viewport container and provides it via context to descendant
 * {@link useVirtualScroll} hooks and {@link VirtualFor} components.
 *
 * When nested, an inner {@link VirtualScrollViewport} shadows any enclosing viewport
 * context for its descendants. When no {@link VirtualScrollViewport} ancestor is present,
 * {@link useVirtualScroll} falls back to the global {@link Window} object.
 *
 * All native attributes and event handlers passed via `props` (other than `component`,
 * `ref`, and `children`) are forwarded directly to the rendered host element.
 *
 * @param props Properties configuring the viewport element tag, attributes, and children.
 * @returns The rendered viewport element wrapping `props.children` in a viewport context provider.
 */
export function VirtualScrollViewport<T extends keyof JSX.IntrinsicElements = 'div'>(props: VirtualScrollViewportProps<T>): JSX.Element {
    isDev && _assertIsOptionalString(
        props.component,
        '<VirtualScrollViewport component>: Invalid property! Expected a string.'
    )

    const [_, rest] = splitProps(props, ['ref', 'component', 'children']);
    let viewport!: Element;
    return (
        <Dynamic
            component={props.component ?? 'div' as any}
            ref={(el: Element) => {
                viewport = el;
                if (typeof props.ref === 'function') {
                    props.ref(el as any);
                }
            }}
            {...rest}
        >
            <_viewportContext.Provider value={() => viewport}>
                {props.children}
            </_viewportContext.Provider>
        </Dynamic>
    );
}

/**
 * Virtualizes and renders a slice of items from a data array using a
 * {@link VirtualScrollStrategy}.
 *
 * Manages a host container element and an internal spacer (expander) element whose
 * dimensions reactively reflect {@link VirtualScrollStrategy.contentSize} and
 * {@link VirtualScrollStrategy.renderOffset}. Only items within the active window
 * calculated by the strategy are rendered into the DOM.
 *
 * During server-side rendering and before client-side hydration completes, renders
 * {@link VirtualForProps.serverFallback} instead of mounting the virtualized container.
 * Once hydration completes on the client, the fallback is asynchronously replaced by
 * the virtualized list.
 *
 * @param props Properties configuring the data source, item renderer, virtualization strategy, and layout options.
 * @returns The virtualized list container, or {@link VirtualForProps.serverFallback} during SSR and hydration.
 */
export function VirtualFor<T extends readonly any[], U extends JSX.Element, V extends JSX.Element>(props: VirtualForProps<T, U, V>): JSX.Element {
    if (isDev) {
        untrack(() => {
            _assertIsOptionalFunction(
                props.containerSetup,
                '<VirtualFor containerSetup>: Invalid optional property type! Expected a function.'
            );
            _assertIsArray(
                props.each,
                '<VirtualFor each>: Invalid property! Expected an array.'
            );
            _assertIsObjectExcludingArray(
                props.strategy,
                '<VirtualFor strategy>: Invalid property! Expected a non-array object.'
            );
            _assertIsVirtualScrollStrategy(
                props.strategy,
                '<VirtualFor strategy>'
            );
            _assertIsOptionalString(
                props.key,
                '<VirtualFor key>: Invalid optional property type! Expected a string.'
            );
            props.orientation != null && _assertIsOneOf(
                props.orientation,
                [ 'verticalTtb', 'verticalBtt', 'horizontalLtr', 'horizontalRtl' ],
                '<VirtualFor orientation>: Invalid property value! Expected one of the ' +
                'following values: \'verticalTtb\', \'verticalBtt\', \'horizontalLtr\', \'horizontalRtl\'.'
            );
            _assertIsFunction(
                props.children,
                '<VirtualFor children>: Invalid property type! Expected a function.'
            )
        });
    }

    const [show, setShow] = createSignal(!(__IS_SERVER__ || sharedConfig.context));

    if (sharedConfig.context) {
        const task = _createTaskObject(() => { setShow(true); });
        _scheduleAsapTask(task);
        onCleanup(() => _cancelTask(task));
    }

    onMount(() => {
        if (typeof props.ref === 'function') {
            const strategy = props.strategy
            const controller: VirtualScrollViewportController = {
                get fullyScrollable() { return strategy.fullyScrollable; },
                getItemOffset: strategy.getItemOffset.bind(strategy),
                isIndexReachable: strategy.isIndexReachable.bind(strategy),
                scrollByOffset: strategy.scrollByOffset.bind(strategy),
                scrollToEnd: strategy.scrollToEnd.bind(strategy),
                scrollToIndex: strategy.scrollToIndex.bind(strategy),
                scrollToOffset: strategy.scrollToOffset.bind(strategy),
                scrollToStart: strategy.scrollToStart.bind(strategy)
            };

            props.ref(controller);
        }
    });

    return (
        <Show when={show()} fallback={props.serverFallback}>
            <_VirtualFor {...props}></_VirtualFor>
        </Show>
    )
}

function _VirtualFor<T extends readonly any[], U extends JSX.Element, V extends JSX.Element>(props: VirtualForProps<T, U, V>): JSX.Element {
    const containerSetup = props.containerSetup;
    const orientation = props.orientation || 'verticalTtb';
    const isVertical = orientation.startsWith('vertical');
    let container: HTMLDivElement = null!;
    let expander: HTMLDivElement = null!;

    onMount(() => {
        if (typeof containerSetup === 'function') {
            containerSetup(container, expander);
        } else {
            container.style.display = 'flex';
            container.style.flexShrink = '0'
            container.style.contain = 'content';
            expander.style.flexShrink = '0';
            if (orientation === 'verticalTtb') {
                container.style.flexDirection = 'column';
                container.style.overflowY = 'hidden';
            } else if (orientation === 'verticalBtt') {
                container.style.flexDirection = 'column-reverse';
                container.style.overflowY = 'hidden';
            } else if (orientation === 'horizontalLtr') {
                container.style.flexDirection = 'row';
                container.style.overflowX = 'hidden';
            } else {
                container.style.flexDirection = 'row-reverse';
                container.style.overflowX = 'hidden';
            }
        }
    });
    
    const virtual = useVirtualScroll({
        strategy: props.strategy,
        orientation,
        get data() {
            return props.each as any;
        },
        get key() {
            return props.key
        },
        elementFilter: (element) => element !== expander,
    });

    createEffect(() => {
        const size = virtual.contentSize;
        if (orientation.startsWith('vertical')) {
            container.style.height = `${size}px`;
        } else {
            container.style.width = `${size}px`;
        }
    });

    createEffect(() => {
        const offset = virtual.renderOffset;
        if (isVertical) {
            expander.style.height = `${offset}px`;
        } else {
            expander.style.width = `${offset}px`;
        }
    });

    return (
        <div ref={(el) => {
            container = el;
            virtual.containerRef(el);
        }}>
            <div ref={expander}></div>
            <For each={virtual.dataSlice}>{(item, index) => <div>{props.children(item, index)}</div>}</For>
        </div>
    );
}