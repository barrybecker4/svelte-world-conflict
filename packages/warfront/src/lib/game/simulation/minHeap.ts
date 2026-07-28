export interface HeapNode {
    f: number;
}

/** Binary min-heap keyed on f-score. */
export class MinHeap<T extends HeapNode> {
    private items: T[] = [];

    get size(): number {
        return this.items.length;
    }

    push(node: T): void {
        this.items.push(node);
        let i = this.items.length - 1;
        while (i > 0) {
            const parent = (i - 1) >> 1;
            if (this.items[parent]!.f <= this.items[i]!.f) break;
            [this.items[parent], this.items[i]] = [this.items[i]!, this.items[parent]!];
            i = parent;
        }
    }

    pop(): T | undefined {
        const top = this.items[0];
        const last = this.items.pop();
        if (this.items.length > 0 && last) {
            this.items[0] = last;
            let i = 0;
            for (;;) {
                const left = i * 2 + 1;
                const right = left + 1;
                let smallest = i;
                if (left < this.items.length && this.items[left]!.f < this.items[smallest]!.f) smallest = left;
                if (right < this.items.length && this.items[right]!.f < this.items[smallest]!.f) smallest = right;
                if (smallest === i) break;
                [this.items[smallest], this.items[i]] = [this.items[i]!, this.items[smallest]!];
                i = smallest;
            }
        }
        return top;
    }
}
