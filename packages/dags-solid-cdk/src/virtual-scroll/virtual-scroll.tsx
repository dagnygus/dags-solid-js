import { Accessor, children, ComponentProps, createContext, createEffect, createRenderEffect, createSignal, For, JSX, onCleanup, onMount, sharedConfig, Show, splitProps, untrack, useContext, ValidComponent } from "solid-js";
import { createStore, reconcile } from "solid-js/store";
import { _cancelTask, _createTaskObject, _scheduleAsapTask } from "../internals/schedulers";
import { Dynamic, isDev } from "solid-js/web";
import { _assertIsNotInHydrationContext } from "../internals/common-assertions";

export type VirtualScrollOrientation = 'verticalTtb' | 'verticalBtt' | 'horizontalRtl' | 'horizontalLtr';

export interface VirtualForProps<T extends readonly any[],  U extends JSX.Element, V extends JSX.Element> {
    each: T;
    children: (item: T[number], index: Accessor<number>) => U;
    strategy: VirtualScrollStrategy;
    serverFallback?: V;
    key?: string
    orientation?: VirtualScrollOrientation;
    containerSetup?: (container: HTMLDivElement, expander: HTMLDivElement) => void;
}

export interface VirtualScrollStrategy {

    readonly startIndex: number;

    readonly renderCount: number;

    readonly renderOffset: number;

    readonly contentSize: number;

    attach(viewport: Window | Element, container: Element, orientation: VirtualScrollOrientation, dataLength: number): void;

    detach(): void

    onDataLengthChanged(length: number): void;

    onDomContentChanged(children: Element[]): void;

}

const _viewportContext = createContext<Element>();

export interface VirtualScrollOptions<T> {
    data: T[];
    strategy: VirtualScrollStrategy;
    orientation?: VirtualScrollOrientation;
    key?: string;
    elementFilter?: (element: Element) => boolean 
}

export interface UseVirtualScrollResult<T> {
    renderCount: number;
    renderOffset: number;
    contentSize: number;
    dataSlice: T[];
    containerRef: (element: Element) => void;
}

export function useVirtualScroll<T>(options: VirtualScrollOptions<T>): UseVirtualScrollResult<T> {
    if (__IS_SERVER__) {
        throw new Error('useVirtualScroll(): This function cannot be called in server environment!')
    }

    isDev && _assertIsNotInHydrationContext(
        'useVirtualScroll(): This function cannot be called during dom hydration!'
    )

    const strategy = options.strategy;
    const orientation = options.orientation || 'verticalTtb';
    const [dataSlice, setDataSlice] = createStore<T[]>([]);
    const getKey = untrack.bind(null, () => options.key ? { key: options.key } : undefined) as any;
    const elementFilter = options.elementFilter ?? (() => true);
    const viewport = useContext(_viewportContext) || window;
    const newlyObserved = new WeakSet<Node>();
    const riseOnDomContentChanged = () => {
        const children = container.children;
        const slice: Element[] = [];
        for (let i = 0; i < children.length; i++) {
            const child = children[i];
            if (elementFilter(child)) {
                slice.push(child);
            }
        }
        strategy.onDomContentChanged(slice);
    };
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
            riseOnDomContentChanged();
        }
    });
    const mutationObserver = new MutationObserver((records) => {
        for (const record of records) {
            const { addedNodes, removedNodes } = record;
            
            for (const node of removedNodes) {
                if (isDev && node.nodeType === Node.TEXT_NODE && (node as Text).data.trim()) {
                    throw new Error(
                        'useVirtualScroll(): Invalid container structure. The container can ' +
                        'only contain element nodes (text nodes and comments are not supported).'
                    );
                }
                if (node.nodeType === Node.ELEMENT_NODE) {
                    resizeObserver.unobserve(node as any);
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
                }
            }

        }

        riseOnDomContentChanged();
    });
    let dataLength = options.data.length;
    let container!: Element;

    onMount(() => {
        if (!container) {
            throw new Error('useVirtualScroll().containerRef: The containerRef callback must be attached to a JSX element!');
        }
        mutationObserver.observe(container, { childList: true });
        strategy.attach(viewport, container, orientation, dataLength);
    });

    createRenderEffect(() => {
        const start = strategy.startIndex;
        const end = start + strategy.renderCount + 1;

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
        mutationObserver.disconnect();
    });

    return {
        get renderCount() { return strategy.renderCount; },
        get renderOffset() { return strategy.renderOffset; },
        get contentSize() { return strategy.contentSize; },
        dataSlice,
        containerRef: (el) => { container = el; }
    }
}

export function VirtualFor<T extends readonly any[], U extends JSX.Element, V extends JSX.Element>(props: VirtualForProps<T, U, V>): JSX.Element {
    const [show, setShow] = createSignal(!(__IS_SERVER__ || sharedConfig.context));

    if (sharedConfig.context) {
        const task = _createTaskObject(() => { setShow(true); });
        _scheduleAsapTask(task);
        onCleanup(() => _cancelTask(task));
    }

    return (
        <Show when={show()} fallback={props.serverFallback}>
            <_VirtualFor {...props}></_VirtualFor>
        </Show>
    )
}

export type VirtualScrollViewportProps<T extends keyof JSX.IntrinsicElements> = {
    component?: T;
} & JSX.IntrinsicElements[T];

export function VirtualScrollViewport<T extends keyof JSX.IntrinsicElements = 'div'>(props: VirtualScrollViewportProps<T>): JSX.Element {
    const [_, rest] = splitProps(props, ['ref', 'component', 'children']);
    let viewport!: Element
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
            <_viewportContext.Provider value={viewport}>
                {props.children}
            </_viewportContext.Provider>
        </Dynamic>
    );
}

function _VirtualFor<T extends readonly any[], U extends JSX.Element, V extends JSX.Element>(props: VirtualForProps<T, U, V>): JSX.Element {
    const containerSetup = props.containerSetup;
    const orientation = props.orientation || 'verticalTtb';
    let container: HTMLDivElement = null!;
    let expander: HTMLDivElement = null!;

    onMount(() => {
        if (typeof containerSetup === 'function') {
            containerSetup(container, expander);
        } else {
            container.style.display = 'flex';
            if (orientation === 'verticalTtb') {
                container.style.flexDirection = 'column';
            } else if (orientation === 'verticalBtt') {
                container.style.flexDirection = 'column-reverse';
            } else if (orientation === 'horizontalRtl') {
                container.style.flexDirection = 'row';
            } else {
                container.style.flexDirection = 'row-reverse';
            }
        }
    })
    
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
        if (orientation.startsWith('vertical')) {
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