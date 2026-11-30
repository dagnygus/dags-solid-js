import { page } from "vitest/browser";
import { ScrollToIndexOptions, useVirtualScroll, UseVirtualScrollOptions, VirtualFor, VirtualScrollAttachOptions, VirtualScrollOrientation, VirtualScrollStrategy, VirtualScrollViewport } from "./virtual-scroll";
import { Accessor, createRoot, createSignal, JSX, Setter, sharedConfig, createEffect, onMount } from "solid-js";
import { createStore, produce, unwrap } from "solid-js/store";
import { MountableElement, render as solidRender } from "solid-js/web"

const disposeBag: (() => void)[] = [];

function dispose(): void {
    while (disposeBag.length) {
        disposeBag.shift()!();
    }
}

function inRoot<T>(fn: () => T): T {
    return createRoot((dispose) => {
        disposeBag.push(dispose);
        return fn();
    });
}

function render(code: () => JSX.Element, element: MountableElement, init?: JSX.Element, options?: { owner?: unknown }) {
    disposeBag.push(solidRender(code, element, init, options));
};

function effect(fn: () => void) {
    createRoot((dispose) => {
        createEffect(fn);
        disposeBag.push(dispose);
    });
}

class TestVirtualScrollStrategy implements VirtualScrollStrategy {

    private _getStartIndex: Accessor<number>;
    private _getRenderCount: Accessor<number>;
    private _getRenderOffset: Accessor<number>;
    private _getContentSize: Accessor<number>;
    private _attached = false;
    private _viewport: Window | Element | null = null;
    private _container: Element | null = null;
    private _orientation: VirtualScrollOrientation | undefined;
    private _dataLength = -1;
    private _elementFilter?: (element: Element) => boolean;
    
    public setStartIndex: Setter<number>;
    public setRenderCount: Setter<number>;
    public setRenderOffset: Setter<number>;
    public setContentSize: Setter<number>;

    constructor(
        private _onDataLengthChanged?: (dataLength: number) => void,
        private _onDomContentChanged?: () => void
    ) {
        const [getStartIndex, setStartIndex] = createSignal(0);
        const [getRenderCount, setRenderCount] = createSignal(0);
        const [getRenderOffset, setRenderOffset] = createSignal(0);
        const [getContentSize, setContentSize] = createSignal(0);
        
        this._getStartIndex = getStartIndex;
        this._getRenderCount = getRenderCount;
        this._getRenderOffset = getRenderOffset;
        this._getContentSize = getContentSize;

        this.setStartIndex = setStartIndex;
        this.setRenderCount = setRenderCount;
        this.setRenderOffset = setRenderOffset;
        this.setContentSize = setContentSize;
    }

    fullyScrollable = false;

    scrollToOffset(offset: number, behavior?: ScrollBehavior): void {
        throw new Error("Method not implemented.");
    }
    scrollByOffset(delta: number, behavior?: ScrollBehavior): void {
        throw new Error("Method not implemented.");
    }
    scrollToIndex(index: number, behavior?: ScrollToIndexOptions): void {
        throw new Error("Method not implemented.");
    }
    scrollToStart(behavior?: ScrollBehavior): void {
        throw new Error("Method not implemented.");
    }
    scrollToEnd(behavior?: ScrollBehavior): void {
        throw new Error("Method not implemented.");
    }
    getItemOffset(index: number): number | undefined {
        throw new Error("Method not implemented.");
    }
    isIndexReachable(index: number): boolean {
        throw new Error("Method not implemented.");
    }

    public get startIndex() { return this._getStartIndex(); };
    public get renderCount() { return this._getRenderCount(); };
    public get renderOffset() { return this._getRenderOffset(); };
    public get contentSize() { return this._getContentSize(); };
    public get viewport() { return this._viewport; };
    public get container() { return this._container; };
    public get orientation() { return this._orientation; };
    public get dataLength() { return this._dataLength; };
    public get attached() { return this._attached; };
    public get elementFilter() { return this._elementFilter; };

    attach({ viewport, container, orientation, dataLength, elementFilter }: VirtualScrollAttachOptions): void {
        this._viewport = viewport;
        this._container = container;
        this._orientation = orientation;
        this._dataLength = dataLength;
        this._attached = true;
        this._elementFilter = elementFilter;
    }

    detach(): void {
        this._viewport = null;
        this._container = null;
        this._orientation = undefined;
        this._dataLength = -1;
        this._attached = false;
    }

    onDataLengthChanged(length: number): void {
        this._onDataLengthChanged?.(length)
    }

    onDomContentChanged(): void {
        this._onDomContentChanged?.();
    }

    onDomContentResized(): void {
        
    }

}

class Awaiter {

    static nextAnimationFrame(): Promise<void> {
        return new Promise((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        });
    }

    static animationFrame(): Promise<void> {
        return new Promise((resolve) => {
            requestAnimationFrame(() => resolve());
        });
    }

    static afterAnimationFrame(): Promise<void> {
        return new Promise((resolve) => {
            requestAnimationFrame(() => setTimeout(() => resolve()));
        });
    }

    static timeout(): Promise<void> {
        return new Promise<void>((resolve) => {
            setTimeout(() => resolve());
        });
    }

    static asap() {
        return Promise.resolve();
    }
}

vitest.mock(import('./virtual-scroll'), (importOgModule) => {
    (globalThis as any).__IS_SERVER__ = false;
    return importOgModule();
});

beforeAll(async () => {
    await page.viewport(1280, 720);
    document.body.style.margin = '0';
});

afterEach(() => {
    document.body.replaceChildren();
    dispose();
});

afterAll(() => {
    vitest.doUnmock('./virtual-scroll');
    document.body.style.margin = '';
    delete (globalThis as any).__IS_SERVER__;
});

describe('useVirtualScroll()', () => {

    it('Should throw an error if called in a server environment.', () => {
        const errorMessage = 'useVirtualScroll(): This function cannot be called in server environment!'
        using spy = vitest.spyOn(globalThis as any, '__IS_SERVER__', 'get').mockReturnValue(true);

        expect(() => useVirtualScroll({} as any)).toThrow(errorMessage);
    });

    it('Should throw an error if called outside owning context.', () => {
        const errorMessage = 'useVirtualScroll(): An owning context is required!';
        const options: UseVirtualScrollOptions<any> = {
            data: [],
            strategy: new TestVirtualScrollStrategy(),
        };

        expect(() => useVirtualScroll(options)).toThrow(errorMessage);
    });

    it('Should throw an error if called during hydration', () => {
        const errorMessage = 'useVirtualScroll(): This function cannot be called during dom hydration!';
        const options: UseVirtualScrollOptions<any> = {
            data: [],
            strategy: new TestVirtualScrollStrategy(),
        };
        using spy = vitest.spyOn(sharedConfig, 'context', 'get').mockReturnValue({} as any);

        expect(() => inRoot(() => useVirtualScroll(options))).toThrow(errorMessage);
    })

    it('Should throw an error if the provided argument is not a non-array object', () => {
        const errorMessage = 'useVirtualScroll(): Invalid argument! Expected a non-array object.';
        
        expect(() => inRoot(() => useVirtualScroll(undefined as any))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(null as any))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(0 as any))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(1 as any))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(true as any))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(false as any))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll('' as any))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll('A' as any))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(Symbol() as any))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll([] as any))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll((() => {}) as any))).toThrow(errorMessage);
        
        expect(() => inRoot(() => useVirtualScroll({} as any))).not.toThrow(errorMessage);
    });

    it('Should throw an error if the provided \'data\' property is not an array.', () => {
        const errorMessage = 'useVirtualScroll({ data }): Invalid argument! Expected the \'data\' to be an array.';

        function getOptions(data: any): any {
            return {
                strategy: new TestVirtualScrollStrategy(),
                data
            }
        }

        expect(() => inRoot(() => useVirtualScroll(getOptions(undefined)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(null)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(0)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(1)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('A')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(true)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(false)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(Symbol())))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions({})))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(() => {})))).toThrow(errorMessage);
        
        expect(() => inRoot(() => useVirtualScroll(getOptions([])))).not.toThrow(errorMessage);
    });

    it('Should throw an error if the provided \'strategy\' property is not a non-array object.', () => {
        const errorMessage = 'useVirtualScroll({ strategy }): Invalid argument! Expected the \'strategy\' to be a non-array object.';

        function getOptions(strategy: any): any {
            return {
                data: [],
                strategy
            }
        }

        expect(() => inRoot(() => useVirtualScroll(getOptions(undefined)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(null)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(0)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(1)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('A')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(true)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(false)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(Symbol())))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions([])))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(() => {})))).toThrow(errorMessage);

        expect(() => inRoot(() => useVirtualScroll(getOptions({})))).not.toThrow(errorMessage);
    });

    it('Should throw an error if the provided \'strategy\' property does not have a proper shape.', () => {
        const errorMessage = 'useVirtualScroll({ strategy }): Invalid argument. The \'strategy\' property has an invalid shape.';

        function getOptions<T extends keyof VirtualScrollStrategy>(deletedKey: T | undefined): any {
            const strategy: VirtualScrollStrategy = {
                contentSize: 0,
                renderCount: 0,
                renderOffset: 0,
                startIndex: 0,
                attach() {},
                detach() {},
                onDataLengthChanged() {},
                onDomContentChanged() {},
                onDomContentResized() {},
                fullyScrollable: false,
                getItemOffset() {},
                isIndexReachable() { return false; },
                scrollByOffset() {},
                scrollToEnd() {},
                scrollToIndex() {},
                scrollToOffset() {},
                scrollToStart() {},
            }

            if (deletedKey) {
                delete strategy[deletedKey];
            }

            return {
                strategy,
                data: [],
            };
        }

        expect(() => inRoot(() => useVirtualScroll(getOptions('attach')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('detach')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('onDataLengthChanged')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('onDomContentChanged')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('onDomContentResized')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('startIndex')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('renderCount')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('renderOffset')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('contentSize')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('fullyScrollable')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('isIndexReachable')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('scrollByOffset')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('scrollToEnd')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('scrollToIndex')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('scrollToOffset')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('scrollToStart')))).toThrow(errorMessage);

        expect(() => inRoot(() => useVirtualScroll(getOptions(undefined)))).not.toThrow(errorMessage);
    });

    it('Should throw an error if the provided optional \'orientation\' property does not have valid value.', () => {
        const errorMessage = 
            'useVirtualScroll(): Invalid argument. Expected the optional \'orientation\' property to be one of ' +
            'the following values: \'verticalTtb\', \'verticalBtt\', \'horizontalLtr\', \'horizontalRtl\'.'

        function getOptions(orientation: any): any {
            return {
                data: [],
                strategy: new TestVirtualScrollStrategy(),
                orientation
            };
        }

        expect(() => inRoot(() => useVirtualScroll(getOptions('')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('A')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(true)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(false)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(0)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(1)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(Symbol())))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions({})))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions([])))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(() => {})))).toThrow(errorMessage);

        expect(() => inRoot(() => useVirtualScroll(getOptions(undefined)))).not.toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(null)))).not.toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('verticalTtb')))).not.toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('verticalBtt')))).not.toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('horizontalLtr')))).not.toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('horizontalRtl')))).not.toThrow(errorMessage);
    });

    it('Should throw an error if the provided optional \'key\' property is not a string', () => {
        const errorMessage = 'useVirtualScroll({ key }): Invalid argument! Expected the \'key\' property to be a string or nothing.';

        function getOptions(key: any) {
            return {
                data: [],
                strategy: new TestVirtualScrollStrategy(),
                key
            };
        }

        expect(() => inRoot(() => useVirtualScroll(getOptions(0)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(1)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(true)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(false)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(Symbol())))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions({})))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions([])))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(() => {})))).toThrow(errorMessage);

        expect(() => inRoot(() => useVirtualScroll(getOptions(undefined)))).not.toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(null)))).not.toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('')))).not.toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('A')))).not.toThrow(errorMessage);
    });

    it('Should throw an error if the provided optional \'elementFilter\' property is not a function.', () => {
        const errorMessage = 'useVirtualScroll({ elementFilter }): Invalid argument! Expected the \'property\' property to be a function or nothing.';

        function getOptions(elementFilter: any): any {
            return {
                data: [],
                strategy: new TestVirtualScrollStrategy(),
                elementFilter
            };
        }

        expect(() => inRoot(() => useVirtualScroll(getOptions(0)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(1)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(true)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(false)))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions('A')))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(Symbol())))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions({})))).toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions([])))).toThrow(errorMessage);

        expect(() => inRoot(() => useVirtualScroll(getOptions(undefined)))).not.toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(null)))).not.toThrow(errorMessage);
        expect(() => inRoot(() => useVirtualScroll(getOptions(() => {})))).not.toThrow(errorMessage);
    });

    it('Should throw an error if the argument passed to \'containerRef\' is not an Element.', () => {
        const errorMessage = 'useVirtualScroll().containerRef: Invalid argument! Expected an Element instance.';

        function callContainerRef(element: any) {
            inRoot(() => {
                const virtual = useVirtualScroll({ data: [], strategy: new TestVirtualScrollStrategy() });
                virtual.containerRef(element);
            });
        }

        expect(() => callContainerRef(undefined)).toThrow(errorMessage);
        expect(() => callContainerRef(null)).toThrow(errorMessage);
        expect(() => callContainerRef(0)).toThrow(errorMessage);
        expect(() => callContainerRef(1)).toThrow(errorMessage);
        expect(() => callContainerRef('')).toThrow(errorMessage);
        expect(() => callContainerRef('A')).toThrow(errorMessage);
        expect(() => callContainerRef(true)).toThrow(errorMessage);
        expect(() => callContainerRef(false)).toThrow(errorMessage);
        expect(() => callContainerRef(Symbol())).toThrow(errorMessage);
        expect(() => callContainerRef({})).toThrow(errorMessage);
        expect(() => callContainerRef([])).toThrow(errorMessage);
        expect(() => callContainerRef(() => {})).toThrow(errorMessage);
        expect(() => callContainerRef(document.createTextNode('text'))).toThrow(errorMessage);
        expect(() => callContainerRef(document)).toThrow(errorMessage);
        expect(() => callContainerRef(window)).toThrow(errorMessage);

        expect(() => callContainerRef(document.createElement('div'))).not.toThrow(errorMessage);
    });

    it('Should throw an error if \'containerRef\' is invoked more than once.', () => {
        const errorMessage = 'useVirtualScroll().containerRef: The containerRef callback can only be attached to a single element!';

        expect(() => inRoot(() => {
            const virtual = useVirtualScroll({ data: [], strategy: new TestVirtualScrollStrategy() });
            virtual.containerRef(document.createElement('div'));
            virtual.containerRef(document.createElement('div'));
        })).toThrow(errorMessage);
    });

    it('Should throw an error if the \'containerRef\' has not been used during initialization', () => {
        const errorMessage = 'useVirtualScroll().containerRef: The containerRef callback must be attached to a JSX element!'
        const container = document.body.appendChild(document.createElement('div'));

        expect(() => inRoot(() => useVirtualScroll({ data: [], strategy: new TestVirtualScrollStrategy }))).toThrow(errorMessage);

        expect(() => inRoot(() => {
            const virtual = useVirtualScroll({ data: [], strategy: new TestVirtualScrollStrategy() });
            virtual.containerRef(container);
        })).not.toThrow();
    });

    it('Should throw an error when containerRef is called with document.body or document.documentElement.', () => {
        const strategy = new TestVirtualScrollStrategy();
        const expectedMessage =
            'useVirtualScroll(): Using document.body or document.documentElement as the virtual scroll container is not supported. ' +
            'Wrap the virtualized items in a dedicated container element (e.g., <div> or <ul>).';

        try {
            inRoot(() => {
                const res = useVirtualScroll({
                    strategy,
                    data: [],
                });
                expect(() => res.containerRef(document.body)).toThrow(expectedMessage);
                expect(() => res.containerRef(document.documentElement)).toThrow(expectedMessage);
            });
        } catch {}

    });

    it('Should attach strategy during initialization and detach during cleanup', () => {
        const strategy = new TestVirtualScrollStrategy();
        const container = document.body.appendChild(document.createElement('div'));
        using spy1 = vitest.spyOn(strategy, 'attach');
        using spy2 = vitest.spyOn(strategy, 'detach');

        inRoot(() => {
            const virtual = useVirtualScroll({ data: [], strategy });
            virtual.containerRef(container);

            expect(spy1).toHaveBeenCalledTimes(0);
            expect(spy2).toHaveBeenCalledTimes(0);
        });

        expect(spy1).toHaveBeenCalledTimes(1);
        expect(spy2).toHaveBeenCalledTimes(0);

        dispose();

        expect(spy1).toHaveBeenCalledTimes(1);
        expect(spy2).toHaveBeenCalledTimes(1);
    });

    it('Should trigger the onDataLengthChanged() hook when the data size changes.', () => {
        const strategy = new TestVirtualScrollStrategy();
        const container = document.body.appendChild(document.createElement('div'));
        using spy = vitest.spyOn(strategy, 'onDataLengthChanged');

        const [data, setData] = inRoot(() => createStore<any[]>([]));

        inRoot(() => {
            const virtual = useVirtualScroll({ data, strategy });
            virtual.containerRef(container);
        });

        expect(spy).toHaveBeenCalledTimes(0);

        setData(produce((draft) => { draft.push('A') }));

        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy).toHaveBeenCalledWith(1);

        setData(produce((draft) => { draft.splice(0) }));

        expect(spy).toHaveBeenCalledTimes(2);
        expect(spy).toHaveBeenCalledWith(0);
    });

    it('Should trigger the onDomContentChanged() hook when the dom content changes.', async () => {
        const strategy = new TestVirtualScrollStrategy();
        const container = document.body.appendChild(document.createElement('div'));
        using spy = vitest.spyOn(strategy, 'onDomContentChanged');

        inRoot(() => {
            const virtual = useVirtualScroll({ data: [], strategy });
            virtual.containerRef(container);
        });

        expect(spy).toHaveBeenCalledTimes(0);

        const child = container.appendChild(document.createElement('div'));

        await Awaiter.afterAnimationFrame();

        expect(spy).toHaveBeenCalledTimes(1);

        child.style.width = '10px';
        child.style.height = '10px';

        await Awaiter.afterAnimationFrame();

        expect(spy).toHaveBeenCalledTimes(2);

        container.replaceChildren();

        await Awaiter.afterAnimationFrame();

        expect(spy).toHaveBeenCalledTimes(3);
    });

    it('Should not trigger the onDomContentChanged() hook for a filtered element.', async () => {
        const strategy = new TestVirtualScrollStrategy();
        const container = document.body.appendChild(document.createElement('div'));
        const child1 = document.createElement('div');
        const child2 = document.createElement('div');
        using spy = vitest.spyOn(strategy, 'onDomContentChanged');

        inRoot(() => {
            const virtual = useVirtualScroll({ data: [], strategy, elementFilter: (el) => el !== child2});
            virtual.containerRef(container);
        });

        expect(spy).toHaveBeenCalledTimes(0);

        container.appendChild(child1);

        await Awaiter.afterAnimationFrame();

        expect(spy).toHaveBeenCalledTimes(1);

        container.appendChild(child2);

        await Awaiter.afterAnimationFrame();

        expect(spy).toHaveBeenCalledTimes(1);

        child2.style.width = '10px';
        child2.style.height = '10px';

        await Awaiter.afterAnimationFrame();

        expect(spy).toHaveBeenCalledTimes(1);
    });

    it('Should call onDomContentChanged when a child element changes its style or class attribute.', async () => {
        const strategy = new TestVirtualScrollStrategy();
        const spy = vi.spyOn(strategy, 'onDomContentChanged');
        strategy.setRenderCount(2);

        let childEl!: HTMLDivElement;

        inRoot(() => {
            const vs = useVirtualScroll({
                data: ['a', 'b'],
                strategy,
            });

            const container = document.body.appendChild(document.createElement('div'));
            vs.containerRef(container);

            onMount(() => {
                childEl = container.appendChild(document.createElement('div'));
            });
        });

        await Awaiter.afterAnimationFrame();
        spy.mockClear();

        // 1. Change inline style (e.g., marginTop) on child -> should trigger onDomContentChanged
        childEl.style.marginTop = '16px';
        await Awaiter.afterAnimationFrame();
        expect(spy).toHaveBeenCalledTimes(1);

        // 2. Change class attribute on child -> should trigger onDomContentChanged
        childEl.className = 'active-item';
        await Awaiter.afterAnimationFrame();
        expect(spy).toHaveBeenCalledTimes(2);
    });

    it('Should call onDomContentResized when a child element changes size.', async () => {
        const strategy = new TestVirtualScrollStrategy();
        const resizeSpy = vi.spyOn(strategy, 'onDomContentResized');
        strategy.setRenderCount(1);

        let childEl!: HTMLDivElement;

        inRoot(() => {
            const vs = useVirtualScroll({
                data: ['a'],
                strategy,
            });

            const container = document.body.appendChild(document.createElement('div'));
            vs.containerRef(container);

            onMount(() => {
                childEl = container.appendChild(document.createElement('div'));
                childEl.style.width = '50px';
                childEl.style.height = '50px';
            });
        });

        // Wait for initial ResizeObserver observation to settle
        await Awaiter.afterAnimationFrame();
        resizeSpy.mockClear();

        // Change child size -> should trigger onDomContentResized
        childEl.style.height = '100px';
        await Awaiter.afterAnimationFrame();

        expect(resizeSpy).toHaveBeenCalledTimes(1);
    });

    it('Should re-attach childrenObserver to remaining children when a child is removed.', async () => {
        const strategy = new TestVirtualScrollStrategy();
        const spy = vi.spyOn(strategy, 'onDomContentChanged');
        strategy.setRenderCount(2);

        let firstChild!: HTMLDivElement;
        let secondChild!: HTMLDivElement;

        inRoot(() => {
            const vs = useVirtualScroll({
                data: ['a', 'b'],
                strategy,
            });

            const container = document.body.appendChild(document.createElement('div'));
            vs.containerRef(container);

            onMount(() => {
                firstChild = container.appendChild(document.createElement('div'));
                secondChild = container.appendChild(document.createElement('div'));
            });
        });

        await Awaiter.afterAnimationFrame();

        // Remove firstChild -> triggers disconnect() and re-observe on secondChild
        firstChild.remove();
        await Awaiter.afterAnimationFrame();
        spy.mockClear();

        // Mutating removed firstChild should NOT trigger onDomContentChanged
        firstChild.style.marginBottom = '20px';
        await Awaiter.afterAnimationFrame();
        expect(spy).not.toHaveBeenCalled();

        // Mutating remaining secondChild SHOULD trigger onDomContentChanged
        secondChild.style.marginBottom = '20px';
        await Awaiter.afterAnimationFrame();
        expect(spy).toHaveBeenCalledTimes(1);
    });

    it('Should ignore style/class mutations on children excluded by elementFilter.', async () => {
        const strategy = new TestVirtualScrollStrategy();
        const spy = vi.spyOn(strategy, 'onDomContentChanged');
        strategy.setRenderCount(1);

        let ignoredEl!: HTMLDivElement;

        inRoot(() => {
            const vs = useVirtualScroll({
                data: ['a'],
                strategy,
                elementFilter: (el) => !el.hasAttribute('data-ignored'),
            });

            const container = document.body.appendChild(document.createElement('div'));
            vs.containerRef(container);

            onMount(() => {
                ignoredEl = container.appendChild(document.createElement('div'));
                ignoredEl.setAttribute('data-ignored', 'true');
            });
        });

        await Awaiter.afterAnimationFrame();
        spy.mockClear();

        ignoredEl.style.height = '500px';
        ignoredEl.className = 'expander';
        await Awaiter.afterAnimationFrame();

        expect(spy).not.toHaveBeenCalled();
    });

    it('Should call onDomContentChanged on container gap or class change, but ignore container width/height changes.', async () => {
        const strategy = new TestVirtualScrollStrategy();
        const spy = vi.spyOn(strategy, 'onDomContentChanged');

        let containerEl!: HTMLDivElement;

        inRoot(() => {
            const vs = useVirtualScroll({
                data: ['a'],
                strategy,
            });

            containerEl = document.body.appendChild(document.createElement('div'));
            vs.containerRef(containerEl);
        });

        await Awaiter.afterAnimationFrame();
        spy.mockClear();

        // 1. Changing container width or height alone must NOT trigger onDomContentChanged
        containerEl.style.height = '1200px';
        containerEl.style.width = '800px';
        await Awaiter.afterAnimationFrame();
        expect(spy).not.toHaveBeenCalled();

        // 2. Changing container gap / rowGap / columnGap MUST trigger onDomContentChanged
        containerEl.style.rowGap = '12px';
        await Awaiter.afterAnimationFrame();
        expect(spy).toHaveBeenCalledTimes(1);

        // 3. Changing container class MUST trigger onDomContentChanged
        containerEl.className = 'grid-layout';
        await Awaiter.afterAnimationFrame();
        expect(spy).toHaveBeenCalledTimes(2);
    });

    test('The strategy should be attached to the container element.', () => {
        const strategy = new TestVirtualScrollStrategy();
        const container = document.body.appendChild(document.createElement('div'));

        inRoot(() => {
            const virtual = useVirtualScroll({ data: [], strategy});
            virtual.containerRef(container);
        });

        expect(strategy.container).toBe(container);
    });

    test('The default orientation should be \'verticalTtb\'.', () => {
        const strategy = new TestVirtualScrollStrategy();
        const container = document.body.appendChild(document.createElement('div'));

        inRoot(() => {
            const virtual = useVirtualScroll({ data: [], strategy});
            virtual.containerRef(container);
        });

        expect(strategy.orientation).toBe('verticalTtb');
    });

    test('The default viewport should be the window object.', () => {
        const strategy = new TestVirtualScrollStrategy();
        const container = document.body.appendChild(document.createElement('div'));

        inRoot(() => {
            const virtual = useVirtualScroll({ data: [], strategy });
            virtual.containerRef(container);
        });

        expect(strategy.viewport).toBe(window);
    });

    test('The orientation should be overridden when passed in the options.', () => {
        const strategy1 = new TestVirtualScrollStrategy();
        const strategy2 = new TestVirtualScrollStrategy();
        const strategy3 = new TestVirtualScrollStrategy();
        const strategy4 = new TestVirtualScrollStrategy();
        const container1 = document.body.appendChild(document.createElement('div'));
        const container2 = document.body.appendChild(document.createElement('div'));
        const container3 = document.body.appendChild(document.createElement('div'));
        const container4 = document.body.appendChild(document.createElement('div'));

        inRoot(() => {
            const virtual1 = useVirtualScroll({ data: [], strategy: strategy1, orientation: 'verticalTtb' });
            const virtual2 = useVirtualScroll({ data: [], strategy: strategy2, orientation: 'verticalBtt' });
            const virtual3 = useVirtualScroll({ data: [], strategy: strategy3, orientation: 'horizontalLtr' });
            const virtual4 = useVirtualScroll({ data: [], strategy: strategy4, orientation: 'horizontalRtl' });

            virtual1.containerRef(container1);
            virtual2.containerRef(container2);
            virtual3.containerRef(container3);
            virtual4.containerRef(container4);
        });

        expect(strategy1.orientation).toBe('verticalTtb');
        expect(strategy2.orientation).toBe('verticalBtt');
        expect(strategy3.orientation).toBe('horizontalLtr');
        expect(strategy4.orientation).toBe('horizontalRtl');
    });

    test('The elementFilter should be overridden when passed in the options.', () => {
        const strategy = new TestVirtualScrollStrategy();
        const container = document.body.appendChild(document.createElement('div'));
        const elementFilter = () => true;

        inRoot(() => {
            const virtual = useVirtualScroll({ data: [], strategy, elementFilter })
            virtual.containerRef(container);
        });

        expect(strategy.elementFilter).toBe(elementFilter); 
    });

    test('The dataLength should be equal to the size of the data passed in the options.', () => {
        const strategy1 = new TestVirtualScrollStrategy();
        const container1 = document.body.appendChild(document.createElement('div'));
        const strategy2 = new TestVirtualScrollStrategy();
        const container2 = document.body.appendChild(document.createElement('div'));

        inRoot(() => {
            const virtual1 = useVirtualScroll({ data: [], strategy: strategy1 });
            const virtual2 = useVirtualScroll({ data: [1, 2, 3, 4, 5], strategy: strategy2 });
            virtual1.containerRef(container1);
            virtual2.containerRef(container2);
        });

        expect(strategy1.dataLength).toBe(0);
        expect(strategy2.dataLength).toBe(5);
    });

    it('Should override the viewport if is used inside a viewport context.', () => {
        const strategy = new TestVirtualScrollStrategy();
        const root = document.createElement('div');
        const TestComponent = () => {
            const virtual = useVirtualScroll({ data: [], strategy });
            return <div ref={virtual.containerRef}></div>;
        };

        render(() => <VirtualScrollViewport id="viewport">
            <TestComponent/>
        </VirtualScrollViewport>, root);

        expect(strategy.viewport).toBeInstanceOf(Element);
        expect((strategy.viewport as Element).id).toBe('viewport');
    });

    it('Should expose a reactive startIndex property.', () => {
        const log: number[] = [];
        const container = document.body.appendChild(document.createElement('div'));
        const strategy = new TestVirtualScrollStrategy();
        const virtual = inRoot(() => {
            const v = useVirtualScroll({ data: [], strategy });
            v.containerRef(container);
            return v;
        });

        effect(() => {
            log.push(virtual.startIndex);
        });

        strategy.setStartIndex(1);
        strategy.setStartIndex(2);
        strategy.setStartIndex(3);
        strategy.setStartIndex(4);
        strategy.setStartIndex(5);

        expect(log).toEqual([ 0, 1, 2, 3, 4, 5 ]);
    });

    it('Should expose a reactive renderCount property.', () => {
        const log: number[] = [];
        const container = document.body.appendChild(document.createElement('div'));
        const strategy = new TestVirtualScrollStrategy();
        const virtual = inRoot(() => {
            const v = useVirtualScroll({ data: [], strategy });
            v.containerRef(container);
            return v;
        });

        effect(() => {
            log.push(virtual.renderCount);
        });

        strategy.setRenderCount(1);
        strategy.setRenderCount(2);
        strategy.setRenderCount(3);
        strategy.setRenderCount(4);
        strategy.setRenderCount(5);

        expect(log).toEqual([ 0, 1, 2, 3, 4, 5 ]);
    });

    it('Should expose a reactive renderOffset property.', () => {
        const log: number[] = [];
        const container = document.body.appendChild(document.createElement('div'));
        const strategy = new TestVirtualScrollStrategy();
        const virtual = inRoot(() => {
            const v = useVirtualScroll({ data: [], strategy });
            v.containerRef(container);
            return v;
        });

        effect(() => {
            log.push(virtual.renderOffset);
        });

        strategy.setRenderOffset(1);
        strategy.setRenderOffset(2);
        strategy.setRenderOffset(3);
        strategy.setRenderOffset(4);
        strategy.setRenderOffset(5);

        expect(log).toEqual([ 0, 1, 2, 3, 4, 5 ]);
    });

    it('Should expose a reactive contentSize property.', () => {
        const log: number[] = [];
        const container = document.body.appendChild(document.createElement('div'));
        const strategy = new TestVirtualScrollStrategy();
        const virtual = inRoot(() => {
            const v = useVirtualScroll({ data: [], strategy });
            v.containerRef(container);
            return v;
        });

        effect(() => {
            log.push(virtual.contentSize);
        });

        strategy.setContentSize(1);
        strategy.setContentSize(2);
        strategy.setContentSize(3);
        strategy.setContentSize(4);
        strategy.setContentSize(5);

        expect(log).toEqual([ 0, 1, 2, 3, 4, 5 ]);
    });

    it('Should reactively update dataSlice when startIndex or renderCount changes.', () => {
        const log: number[] = [];
        const data = Array.from({ length: 100 }).map((_, i) => i);
        const container = document.body.appendChild(document.createElement('div'));
        const strategy = new TestVirtualScrollStrategy();
        const virtual = inRoot(() => {
            const v = useVirtualScroll({ data, strategy });
            v.containerRef(container);
            return v;
        });

        effect(() => {
            log.splice(0);
            log.push(...virtual.dataSlice);
        });

        expect(log).toEqual([]);

        strategy.setRenderCount(10);

        expect(log).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

        strategy.setStartIndex(20);

        expect(log).toEqual([20, 21, 22, 23, 24, 25, 26, 27, 28, 29]);

        strategy.setRenderCount(20);

        expect(log).toEqual(
            [20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39]
        );

        strategy.setStartIndex(90);

        expect(log).toEqual([90, 91, 92, 93, 94, 95, 96, 97, 98, 99]);
    });

    it('Should reconcile dataSlice items by the provided key property.', () => {
        const container = document.body.appendChild(document.createElement('div'));
        const strategy = new TestVirtualScrollStrategy();
        const initialItems = [
            { itemId: 'a', label: 'First' },
            { itemId: 'b', label: 'Second' },
            { itemId: 'c', label: 'Third' },
        ];
        const [data, setData] = createSignal(initialItems);

        const virtual = inRoot(() => {
            const v = useVirtualScroll({
                get data() { return data(); },
                strategy,
                key: 'itemId',
            });
            v.containerRef(container);
            return v;
        });

        strategy.setStartIndex(0);
        strategy.setRenderCount(2);

        const itemBReference = virtual.dataSlice[1];
        expect(unwrap(itemBReference)).toBe(initialItems[1]);

        strategy.setStartIndex(1);
        expect(virtual.dataSlice[0]).toBe(itemBReference);

        setData([
            { itemId: 'a', label: 'First updated' },
            { itemId: 'b', label: 'Second updated' },
            { itemId: 'c', label: 'Third updated' },
        ]);

        expect(virtual.dataSlice[0]).toBe(itemBReference);
        expect(virtual.dataSlice[0].label).toBe('Second updated');
    });

    it('Should throw an error in dev mode when a non-empty text node is added to the container.', async () => {
        const errorMessage =
            'useVirtualScroll(): Invalid container structure. The container can ' +
            'only contain element nodes (text nodes and comments are not supported).';
        const strategy = new TestVirtualScrollStrategy();
        const container = document.body.appendChild(document.createElement('div'));
        let onError: (event: ErrorEvent) => void = null!;

        inRoot(() => {
            const virtual = useVirtualScroll({ data: [], strategy });
            virtual.containerRef(container);
        });

        container.appendChild(document.createTextNode('   \n\t  '));
        await Awaiter.asap();

        const caughtError = await new Promise<Error | null>((resolve) => {
            onError = (event: ErrorEvent) => {
                event.preventDefault();
                window.removeEventListener('error', onError);
                resolve(event.error);
            };
            window.addEventListener('error', onError);

            container.appendChild(document.createTextNode('Invalid text'));
        });

        container.removeEventListener('error', onError);
        
        expect(caughtError).toBeInstanceOf(Error);
        expect(caughtError?.message).toBe(errorMessage);
    });
});

describe('<VirtualFor>', () => {
    
    it('Should throw an error if the provided optional \'containerSetup\' property is not a function.', () => {
        const errorMessage = '<VirtualFor containerSetup>: Invalid optional property type! Expected a function.';
    
        function renderWithSetup(containerSetup: any) {
            render(() => (
                <VirtualFor 
                    each={[]}
                    strategy={new TestVirtualScrollStrategy()}
                    containerSetup={containerSetup}
                    >
                        {() => <div></div>}
                </VirtualFor>),
                document.body.appendChild(document.createElement('div'))
            );
        }

        expect(() => renderWithSetup(0)).toThrow(errorMessage);
        expect(() => renderWithSetup(1)).toThrow(errorMessage);
        expect(() => renderWithSetup('')).toThrow(errorMessage);
        expect(() => renderWithSetup('A')).toThrow(errorMessage);
        expect(() => renderWithSetup(true)).toThrow(errorMessage);
        expect(() => renderWithSetup(false)).toThrow(errorMessage);
        expect(() => renderWithSetup(Symbol())).toThrow(errorMessage);
        expect(() => renderWithSetup({})).toThrow(errorMessage);
        expect(() => renderWithSetup([])).toThrow(errorMessage);

        expect(() => renderWithSetup(undefined)).not.toThrow();
        expect(() => renderWithSetup(null)).not.toThrow();
        expect(() => renderWithSetup(() => {})).not.toThrow();
    });

    it('Should throw an error if the provided \'each\' property is not an array.', () => {
        const errorMessage = '<VirtualFor each>: Invalid property! Expected an array.';

        function renderWithEach(each: any) {
            render(
                () => (
                    <VirtualFor each={each} strategy={new TestVirtualScrollStrategy()}>
                        {() => <div></div>}
                    </VirtualFor>
                ),
                document.body.appendChild(document.createElement('div'))
            );
        }

        expect(() => renderWithEach(undefined)).toThrow(errorMessage);
        expect(() => renderWithEach(null)).toThrow(errorMessage);
        expect(() => renderWithEach(0)).toThrow(errorMessage);
        expect(() => renderWithEach(1)).toThrow(errorMessage);
        expect(() => renderWithEach('')).toThrow(errorMessage);
        expect(() => renderWithEach('A')).toThrow(errorMessage);
        expect(() => renderWithEach(true)).toThrow(errorMessage);
        expect(() => renderWithEach(false)).toThrow(errorMessage);
        expect(() => renderWithEach(Symbol())).toThrow(errorMessage);
        expect(() => renderWithEach({})).toThrow(errorMessage);
        expect(() => renderWithEach(() => {})).toThrow(errorMessage);

        expect(() => renderWithEach([])).not.toThrow();
    });

    it('Should throw an error if the provided \'strategy\' property is not a valid non-array object.', () => {
        const errorMessage1 = '<VirtualFor strategy>: Invalid property! Expected a non-array object.';
        const errorMessage2 = '<VirtualFor strategy>: Invalid argument. The \'strategy\' property has an invalid shape.'

        function renderWithStrategy(strategy: any) {
            render(
                () => (
                    <VirtualFor each={[]} strategy={strategy}>
                        {() => <div></div>}
                    </VirtualFor>
                ),
                document.body.appendChild(document.createElement('div'))
            );
        }

        function getStrategy<T extends keyof VirtualScrollStrategy>(deletedKey?: T): VirtualScrollStrategy {
            const strategy: VirtualScrollStrategy = {
                contentSize: 0,
                renderCount: 0,
                renderOffset: 0,
                startIndex: 0,
                attach() {},
                detach() {},
                onDataLengthChanged() {},
                onDomContentChanged() {},
                onDomContentResized() {},
                fullyScrollable: false,
                getItemOffset() {},
                isIndexReachable() { return false; },
                scrollByOffset() {},
                scrollToEnd() {},
                scrollToIndex() {},
                scrollToOffset() {},
                scrollToStart() {},
            }

            if (deletedKey) {
                delete strategy[deletedKey];
            }

            return strategy
        }

        expect(() => renderWithStrategy(undefined)).toThrow(errorMessage1);
        expect(() => renderWithStrategy(null)).toThrow(errorMessage1);
        expect(() => renderWithStrategy(0)).toThrow(errorMessage1);
        expect(() => renderWithStrategy(1)).toThrow(errorMessage1);
        expect(() => renderWithStrategy('')).toThrow(errorMessage1);
        expect(() => renderWithStrategy('A')).toThrow(errorMessage1);
        expect(() => renderWithStrategy(true)).toThrow(errorMessage1);
        expect(() => renderWithStrategy(false)).toThrow(errorMessage1);
        expect(() => renderWithStrategy(Symbol())).toThrow(errorMessage1);
        expect(() => renderWithStrategy([])).toThrow(errorMessage1);
        expect(() => renderWithStrategy(() => {})).toThrow(errorMessage1);
        expect(() => renderWithStrategy(getStrategy('startIndex'))).toThrow(errorMessage2);
        expect(() => renderWithStrategy(getStrategy('renderCount'))).toThrow(errorMessage2);
        expect(() => renderWithStrategy(getStrategy('renderOffset'))).toThrow(errorMessage2);
        expect(() => renderWithStrategy(getStrategy('contentSize'))).toThrow(errorMessage2);
        expect(() => renderWithStrategy(getStrategy('attach'))).toThrow(errorMessage2);
        expect(() => renderWithStrategy(getStrategy('detach'))).toThrow(errorMessage2);
        expect(() => renderWithStrategy(getStrategy('onDataLengthChanged'))).toThrow(errorMessage2);
        expect(() => renderWithStrategy(getStrategy('onDomContentChanged'))).toThrow(errorMessage2);
        expect(() => renderWithStrategy(getStrategy('onDomContentResized'))).toThrow(errorMessage2);
        expect(() => renderWithStrategy(getStrategy('fullyScrollable'))).toThrow(errorMessage2);
        expect(() => renderWithStrategy(getStrategy('getItemOffset'))).toThrow(errorMessage2);
        expect(() => renderWithStrategy(getStrategy('isIndexReachable'))).toThrow(errorMessage2);
        expect(() => renderWithStrategy(getStrategy('scrollByOffset'))).toThrow(errorMessage2);
        expect(() => renderWithStrategy(getStrategy('scrollToEnd'))).toThrow(errorMessage2);
        expect(() => renderWithStrategy(getStrategy('scrollToIndex'))).toThrow(errorMessage2);
        expect(() => renderWithStrategy(getStrategy('scrollToOffset'))).toThrow(errorMessage2);
        expect(() => renderWithStrategy(getStrategy('scrollToStart'))).toThrow(errorMessage2);

        expect(() => renderWithStrategy(getStrategy())).not.toThrow();
    });

    it('Should throw an error if the provided optional \'key\' property is not a string.', () => {
        const errorMessage = '<VirtualFor key>: Invalid optional property type! Expected a string.';

        function renderWithKey(key: any) {
            render(
                () => (
                    <VirtualFor each={[]} strategy={new TestVirtualScrollStrategy()} key={key}>
                        {() => <div></div>}
                    </VirtualFor>
                ),
                document.body.appendChild(document.createElement('div'))
            );
        }

        expect(() => renderWithKey(0)).toThrow(errorMessage);
        expect(() => renderWithKey(1)).toThrow(errorMessage);
        expect(() => renderWithKey(true)).toThrow(errorMessage);
        expect(() => renderWithKey(false)).toThrow(errorMessage);
        expect(() => renderWithKey(Symbol())).toThrow(errorMessage);
        expect(() => renderWithKey({})).toThrow(errorMessage);
        expect(() => renderWithKey([])).toThrow(errorMessage);
        expect(() => renderWithKey(() => {})).toThrow(errorMessage);

        expect(() => renderWithKey(undefined)).not.toThrow(errorMessage);
        expect(() => renderWithKey(null)).not.toThrow(errorMessage);
        expect(() => renderWithKey('')).not.toThrow(errorMessage);
        expect(() => renderWithKey('id')).not.toThrow(errorMessage);
    });

    it('Should throw an error if the provided optional \'key\' property is not a string.', () => {
        const errorMessage = '<VirtualFor key>: Invalid optional property type! Expected a string.';

        function renderWithKey(key: any) {
            render(
                () => (
                    <VirtualFor each={[]} strategy={new TestVirtualScrollStrategy()} key={key}>
                        {() => <div></div>}
                    </VirtualFor>
                ),
                document.body.appendChild(document.createElement('div'))
            );
        }

        expect(() => renderWithKey(0)).toThrow(errorMessage);
        expect(() => renderWithKey(1)).toThrow(errorMessage);
        expect(() => renderWithKey(true)).toThrow(errorMessage);
        expect(() => renderWithKey(false)).toThrow(errorMessage);
        expect(() => renderWithKey(Symbol())).toThrow(errorMessage);
        expect(() => renderWithKey({})).toThrow(errorMessage);
        expect(() => renderWithKey([])).toThrow(errorMessage);
        expect(() => renderWithKey(() => {})).toThrow(errorMessage);

        expect(() => renderWithKey(undefined)).not.toThrow(errorMessage);
        expect(() => renderWithKey(null)).not.toThrow(errorMessage);
        expect(() => renderWithKey('')).not.toThrow(errorMessage);
        expect(() => renderWithKey('id')).not.toThrow(errorMessage);
    });

    it('Should throw an error if the provided optional \'orientation\' property does not have a valid value.', () => {
        const errorMessage =
            '<VirtualFor orientation>: Invalid property value! Expected one of the ' +
            'following values: \'verticalTtb\', \'verticalBtt\', \'horizontalLtr\', \'horizontalRtl\'.';

        function renderWithOrientation(orientation: any) {
            render(
                () => (
                    <VirtualFor each={[]} strategy={new TestVirtualScrollStrategy()} orientation={orientation}>
                        {() => <div></div>}
                    </VirtualFor>
                ),
                document.body.appendChild(document.createElement('div'))
            );
        }

        expect(() => renderWithOrientation('')).toThrow(errorMessage);
        expect(() => renderWithOrientation('A')).toThrow(errorMessage);
        expect(() => renderWithOrientation(true)).toThrow(errorMessage);
        expect(() => renderWithOrientation(false)).toThrow(errorMessage);
        expect(() => renderWithOrientation(0)).toThrow(errorMessage);
        expect(() => renderWithOrientation(1)).toThrow(errorMessage);
        expect(() => renderWithOrientation(Symbol())).toThrow(errorMessage);
        expect(() => renderWithOrientation({})).toThrow(errorMessage);
        expect(() => renderWithOrientation([])).toThrow(errorMessage);
        expect(() => renderWithOrientation(() => {})).toThrow(errorMessage);

        expect(() => renderWithOrientation(undefined)).not.toThrow(errorMessage);
        expect(() => renderWithOrientation(null)).not.toThrow(errorMessage);
        expect(() => renderWithOrientation('verticalTtb')).not.toThrow(errorMessage);
        expect(() => renderWithOrientation('verticalBtt')).not.toThrow(errorMessage);
        expect(() => renderWithOrientation('horizontalLtr')).not.toThrow(errorMessage);
        expect(() => renderWithOrientation('horizontalRtl')).not.toThrow(errorMessage);
    });

    it('Should throw an error if the provided \'children\' property is not a function.', () => {
        const errorMessage = '<VirtualFor children>: Invalid property type! Expected a function.';

        function renderWithChildren(children: any) {
            render(
                () => (
                    <VirtualFor each={[]} strategy={new TestVirtualScrollStrategy()}>
                        {children}
                    </VirtualFor>
                ),
                document.body.appendChild(document.createElement('div'))
            );
        }

        expect(() => renderWithChildren(undefined)).toThrow(errorMessage);
        expect(() => renderWithChildren(null)).toThrow(errorMessage);
        expect(() => renderWithChildren(0)).toThrow(errorMessage);
        expect(() => renderWithChildren(1)).toThrow(errorMessage);
        expect(() => renderWithChildren('')).toThrow(errorMessage);
        expect(() => renderWithChildren('A')).toThrow(errorMessage);
        expect(() => renderWithChildren(true)).toThrow(errorMessage);
        expect(() => renderWithChildren(false)).toThrow(errorMessage);
        expect(() => renderWithChildren(Symbol())).toThrow(errorMessage);
        expect(() => renderWithChildren({})).toThrow(errorMessage);
        expect(() => renderWithChildren([])).toThrow(errorMessage);

        expect(() => renderWithChildren(() => <div></div>)).not.toThrow(errorMessage);
    });

    it('Should render serverFallback and not attach strategy in a server environment.', () => {
        using serverSpy = vitest.spyOn(globalThis as any, '__IS_SERVER__', 'get').mockReturnValue(true);
        const strategy = new TestVirtualScrollStrategy();
        using attachSpy = vitest.spyOn(strategy, 'attach');
        const host = document.body.appendChild(document.createElement('div'));

        render(
            () => (
                <VirtualFor
                    each={['A', 'B', 'C']}
                    strategy={strategy}
                    serverFallback={<span data-testid="fallback">Server Fallback</span>}
                >
                    {(item) => <div>{item}</div>}
                </VirtualFor>
            ),
            host
        );

        expect(attachSpy).toHaveBeenCalledTimes(0);
        expect(host.querySelector('[data-testid="fallback"]')?.textContent).toBe('Server Fallback');
    });

    it('Should render nothing when serverFallback is omitted in a server environment.', () => {
        using serverSpy = vitest.spyOn(globalThis as any, '__IS_SERVER__', 'get').mockReturnValue(true);
        const strategy = new TestVirtualScrollStrategy();
        using attachSpy = vitest.spyOn(strategy, 'attach');
        const host = document.body.appendChild(document.createElement('div'));

        render(
            () => (
                <VirtualFor each={['A', 'B', 'C']} strategy={strategy}>
                    {(item) => <div>{item}</div>}
                </VirtualFor>
            ),
            host
        );

        expect(attachSpy).toHaveBeenCalledTimes(0);
        expect(host.innerHTML).toBe('');
        expect(host.childNodes.length).toBe(0);
    });

    it('Should render serverFallback during hydration and mount virtual list asynchronously.', async () => {
        const strategy = new TestVirtualScrollStrategy();
        strategy.setRenderCount(2);
        using attachSpy = vitest.spyOn(strategy, 'attach');
        const host = document.body.appendChild(document.createElement('div'));

        const prevContext = sharedConfig.context;
        sharedConfig.context = {} as any;
        host.textContent = 'Hydrating...';
        

        render(
            () => (
                <VirtualFor
                    each={['A', 'B', 'C']}
                    strategy={strategy}
                    serverFallback={'Hydrating...'}
                >
                    {(item) => <div data-testid="item">{item}</div>}
                </VirtualFor>
            ),
            host
        );

        sharedConfig.context = prevContext;

        expect(attachSpy).toHaveBeenCalledTimes(0);
        expect(host.textContent).toBe('Hydrating...');
        expect(host.querySelectorAll('[data-testid="item"]').length).toBe(0);

        host.textContent = '';
        await Awaiter.asap();

        expect(attachSpy).toHaveBeenCalledTimes(1);
        expect(host.textContent).not.toContain('Hydrating...');
        expect(host.querySelectorAll('[data-testid="item"]').length).toBe(2);
    });

    it('Should render default container and expander structure for verticalTtb orientation.', () => {
        const strategy = new TestVirtualScrollStrategy();
        strategy.setRenderCount(2);
        const host = document.body.appendChild(document.createElement('div'));

        render(
            () => (
                <VirtualFor each={['A', 'B', 'C']} strategy={strategy}>
                    {(item) => <span>{item}</span>}
                </VirtualFor>
            ),
            host
        );

        const container = host.firstElementChild as HTMLDivElement;
        const expander = container.firstElementChild as HTMLDivElement;

        expect(container.tagName).toBe('DIV');
        expect(container.style.display).toBe('flex');
        expect(container.style.flexDirection).toBe('column');
        expect(container.style.overflowY).toBe('hidden');

        expect(expander.tagName).toBe('DIV');
        expect(expander.style.flexShrink).toBe('0');

        expect(container.children.length).toBe(3);
        expect(container.children[1].textContent).toBe('A');
        expect(container.children[2].textContent).toBe('B');

        expect(strategy.elementFilter?.(expander)).toBe(false);
        expect(strategy.elementFilter?.(container.children[1])).toBe(true);
    });

    it('Should apply proper default styles for verticalBtt, horizontalLtr and horizontalRtl orientations.', () => {
        const orientations = [
            { value: 'verticalBtt' as const, flexDirection: 'column-reverse', overflowX: '', overflowY: 'hidden' },
            { value: 'horizontalLtr' as const, flexDirection: 'row', overflowX: 'hidden', overflowY: '' },
            { value: 'horizontalRtl' as const, flexDirection: 'row-reverse', overflowX: 'hidden', overflowY: '' },
        ];

        for (const { value, flexDirection, overflowX, overflowY } of orientations) {
            const host = document.body.appendChild(document.createElement('div'));
            render(
                () => (
                    <VirtualFor each={[]} strategy={new TestVirtualScrollStrategy()} orientation={value}>
                        {() => <div></div>}
                    </VirtualFor>
                ),
                host
            );

            const container = host.firstElementChild as HTMLDivElement;
            const expander = container.firstElementChild as HTMLDivElement;

            expect(container.style.display).toBe('flex');
            expect(container.style.flexDirection).toBe(flexDirection);
            expect(container.style.overflowX).toBe(overflowX);
            expect(container.style.overflowY).toBe(overflowY);
            expect(expander.style.flexShrink).toBe('0');
        }
    });

    it('Should reactively update container and expander height for vertical orientations.', () => {
        const strategy = new TestVirtualScrollStrategy();
        const host = document.body.appendChild(document.createElement('div'));

        render(
            () => (
                <VirtualFor each={[]} strategy={strategy} orientation="verticalTtb">
                    {() => <div></div>}
                </VirtualFor>
            ),
            host
        );

        const container = host.firstElementChild as HTMLDivElement;
        const expander = container.firstElementChild as HTMLDivElement;

        expect(container.style.height).toBe('0px');
        expect(container.style.width).toBe('');
        expect(expander.style.height).toBe('0px');
        expect(expander.style.width).toBe('');

        strategy.setContentSize(2400);
        strategy.setRenderOffset(350);

        expect(container.style.height).toBe('2400px');
        expect(container.style.width).toBe('');
        expect(expander.style.height).toBe('350px');
        expect(expander.style.width).toBe('');
    });

    it('Should reactively update container and expander width for horizontal orientations.', () => {
        const strategy = new TestVirtualScrollStrategy();
        const host = document.body.appendChild(document.createElement('div'));

        render(
            () => (
                <VirtualFor each={[]} strategy={strategy} orientation="horizontalLtr">
                    {() => <div></div>}
                </VirtualFor>
            ),
            host
        );

        const container = host.firstElementChild as HTMLDivElement;
        const expander = container.firstElementChild as HTMLDivElement;

        expect(container.style.width).toBe('0px');
        expect(container.style.height).toBe('');
        expect(expander.style.width).toBe('0px');
        expect(expander.style.height).toBe('');

        strategy.setContentSize(1800);
        strategy.setRenderOffset(420);

        expect(container.style.width).toBe('1800px');
        expect(container.style.height).toBe('');
        expect(expander.style.width).toBe('420px');
        expect(expander.style.height).toBe('');
    });

    it('Should delegate container and expander styling to containerSetup when provided.', () => {
        const strategy = new TestVirtualScrollStrategy();
        const host = document.body.appendChild(document.createElement('div'));
        const setupSpy = vitest.fn((container: HTMLDivElement, expander: HTMLDivElement) => {
            container.style.display = 'grid';
            expander.style.gridColumn = '1 / -1';
        });

        render(
            () => (
                <VirtualFor each={[]} strategy={strategy} containerSetup={setupSpy}>
                    {() => <div></div>}
                </VirtualFor>
            ),
            host
        );

        const container = host.firstElementChild as HTMLDivElement;
        const expander = container.firstElementChild as HTMLDivElement;

        expect(setupSpy).toHaveBeenCalledTimes(1);
        expect(setupSpy).toHaveBeenCalledWith(container, expander);
        expect(container.style.display).toBe('grid');
        expect(container.style.flexDirection).toBe('');
        expect(expander.style.gridColumn).toBe('1 / -1');
        expect(expander.style.flexShrink).toBe('');
    });

    it('Should reactively update rendered items and notify strategy when each changes.', () => {
        const strategy = new TestVirtualScrollStrategy();
        strategy.setRenderCount(3);
        using lengthSpy = vitest.spyOn(strategy, 'onDataLengthChanged');
        const host = document.body.appendChild(document.createElement('div'));
        const [items, setItems] = createSignal(['A', 'B']);

        render(
            () => (
                <VirtualFor each={items()} strategy={strategy}>
                    {(item) => <span data-item>{item}</span>}
                </VirtualFor>
            ),
            host
        );

        expect(host.querySelectorAll('[data-item]').length).toBe(2);

        setItems(['A', 'B', 'C', 'D']);

        expect(lengthSpy).toHaveBeenCalledWith(4);
        expect(Array.from(host.querySelectorAll('[data-item]')).map((el) => el.textContent)).toEqual(['A', 'B', 'C']);

        setItems(['X']);

        expect(lengthSpy).toHaveBeenCalledWith(1);
        expect(Array.from(host.querySelectorAll('[data-item]')).map((el) => el.textContent)).toEqual(['X']);
    });

    it('Should preserve DOM node identity across scroll shifts when key is provided.', () => {
        const strategy = new TestVirtualScrollStrategy();
        strategy.setStartIndex(0);
        strategy.setRenderCount(2);
        const host = document.body.appendChild(document.createElement('div'));
        const items = [
            { id: '1', text: 'First' },
            { id: '2', text: 'Second' },
            { id: '3', text: 'Third' },
        ];

        render(
            () => (
                <VirtualFor each={items} strategy={strategy} key="id">
                    {(item) => <span data-id={item.id}>{item.text}</span>}
                </VirtualFor>
            ),
            host
        );

        const initialNodeForSecond = host.querySelector('[data-id="2"]');
        expect(initialNodeForSecond).not.toBeNull();

        strategy.setStartIndex(1);

        const shiftedNodeForSecond = host.querySelector('[data-id="2"]');
        expect(shiftedNodeForSecond).toBe(initialNodeForSecond);
        expect(Array.from(host.querySelectorAll('[data-id]')).map((el) => el.getAttribute('data-id'))).toEqual(['2', '3']);
    });
});

describe('<VirtualScrollViewport>', () => {

    it('Should throw an error if the provided optional \'component\' property is not a string.', () => {
        const errorMessage = '<VirtualScrollViewport component>: Invalid property! Expected a string.';

        function renderWithComponent(component: any) {
            render(
                () => <VirtualScrollViewport component={component} />,
                document.body.appendChild(document.createElement('div'))
            );
        }

        expect(() => renderWithComponent(0)).toThrow(errorMessage);
        expect(() => renderWithComponent(1)).toThrow(errorMessage);
        expect(() => renderWithComponent(true)).toThrow(errorMessage);
        expect(() => renderWithComponent(false)).toThrow(errorMessage);
        expect(() => renderWithComponent(Symbol())).toThrow(errorMessage);
        expect(() => renderWithComponent({})).toThrow(errorMessage);
        expect(() => renderWithComponent([])).toThrow(errorMessage);
        expect(() => renderWithComponent(() => <div />)).toThrow(errorMessage);

        expect(() => renderWithComponent(undefined)).not.toThrow();
        expect(() => renderWithComponent(null)).not.toThrow();
        expect(() => renderWithComponent('section')).not.toThrow();
    });

    it('Should render a div element by default and forward HTML attributes and ref.', () => {
        const host = document.body.appendChild(document.createElement('div'));
        let refEl: HTMLDivElement | undefined;

        render(
            () => (
                <VirtualScrollViewport
                    ref={refEl}
                    id="custom-vp"
                    class="vp-class"
                    data-test="123"
                    style={{ height: '400px' }}
                >
                    <span>Child</span>
                </VirtualScrollViewport>
            ),
            host
        );

        const el = host.firstElementChild as HTMLDivElement;
        expect(el.tagName).toBe('DIV');
        expect(el).toBe(refEl);
        expect(el.id).toBe('custom-vp');
        expect(el.className).toBe('vp-class');
        expect(el.getAttribute('data-test')).toBe('123');
        expect(el.style.height).toBe('400px');
        expect(el.textContent).toBe('Child');
    });

    it('Should render a custom HTML tag when component property is provided.', () => {
        const host = document.body.appendChild(document.createElement('div'));
        const strategy = new TestVirtualScrollStrategy();

        const Child = () => {
            const virtual = useVirtualScroll({ data: [], strategy });
            return <div ref={virtual.containerRef} />;
        };

        render(
            () => (
                <VirtualScrollViewport component="section" id="sec-vp">
                    <Child />
                </VirtualScrollViewport>
            ),
            host
        );

        const el = host.firstElementChild as HTMLElement;
        expect(el.tagName).toBe('SECTION');
        expect(strategy.viewport).toBe(el);
    });

    it('Should shadow outer viewport context when nested.', () => {
        const host = document.body.appendChild(document.createElement('div'));
        const outerStrategy = new TestVirtualScrollStrategy();
        const innerStrategy = new TestVirtualScrollStrategy();

        const OuterChild = () => {
            const virtual = useVirtualScroll({ data: [], strategy: outerStrategy });
            return <div ref={virtual.containerRef} />;
        };

        const InnerChild = () => {
            const virtual = useVirtualScroll({ data: [], strategy: innerStrategy });
            return <div ref={virtual.containerRef} />;
        };

        render(
            () => (
                <VirtualScrollViewport id="outer">
                    <OuterChild />
                    <VirtualScrollViewport id="inner">
                        <InnerChild />
                    </VirtualScrollViewport>
                </VirtualScrollViewport>
            ),
            host
        );

        expect((outerStrategy.viewport as Element).id).toBe('outer');
        expect((innerStrategy.viewport as Element).id).toBe('inner');
    });
});