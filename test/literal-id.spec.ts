import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import jsdomGlobal from 'jsdom-global';
import Highlighter from '../src/index';

describe('Literal highlight IDs', () => {

    let cleanup: () => void;
    let highlighter: Highlighter;
    const text = '0123456789';
    const originalHtml = `<p>${text}</p>`;
    const meta = (textOffset: number) => ({ parentTagName: 'P', parentIndex: 0, textOffset });

    beforeEach(() => {
        cleanup = jsdomGlobal();
        document.body.innerHTML = originalHtml;
        highlighter = new Highlighter();
    });

    afterEach(() => {
        highlighter.dispose();
        cleanup();
    });

    const restore = (id: string, start: number, end: number) => {
        expect(highlighter.fromStore(meta(start), meta(end), text.slice(start, end), id)).not.to.be.null;
    };

    const highlightedText = (id: string) => highlighter.getDoms(id).map(node => node.textContent).join('');

    it('keeps ordinary non-overlapping persisted highlights independent', () => {
        restore('first', 0, 2);
        restore('second', 5, 7);
        expect(highlightedText('first')).to.equal('01');
        expect(highlightedText('second')).to.equal('56');
        highlighter.remove('first');
        expect(highlightedText('second')).to.equal('56');
        highlighter.remove('second');
        expect(document.body.innerHTML).to.equal(originalHtml);
    });

    it('treats a regex-opening bracket as a literal ID', () => {
        restore('[', 1, 4);
        expect(highlightedText('[')).to.equal('123');
        highlighter.remove('[');
        expect(document.body.innerHTML).to.equal(originalHtml);
    });

    [
        ['a.b', 'axb'],
        ['abc', 'zabc'],
    ].forEach(([id, otherId]) => {
        it(`does not confuse ${id} with ${otherId} in overlapping highlights`, () => {
            restore(id, 0, 2);
            restore(otherId, 4, 8);
            restore('cover', 5, 7);
            expect(highlightedText(id)).to.equal('01');

            highlighter.remove(id);
            expect(highlightedText(otherId)).to.equal('4567');
            highlighter.remove('cover');
            highlighter.remove(otherId);
            expect(document.body.innerHTML).to.equal(originalHtml);
        });
    });

    it('promotes a quoted extra ID and restores its style', () => {
        restore('say"hi', 1, 8);
        highlighter.addClass('original', 'say"hi');
        restore('cover', 3, 5);

        highlighter.remove('cover');
        expect(highlightedText('say"hi')).to.equal('1234567');
        expect(highlighter.getDoms('say"hi').every(node => node.classList.contains('original'))).to.be.true;

        highlighter.remove('say"hi');
        expect(document.body.innerHTML).to.equal(originalHtml);
    });

    it('uses the current wrapper after a removal hook replaces it', () => {
        restore('prior', 4, 8);
        highlighter.addClass('old-style', 'prior');
        restore('cover', 2, 6);

        highlighter.hooks.Remove.UpdateNodes.tap((id, _node, action) => {
            if (id === 'cover' && action === 'remove') {
                const old = highlighter.getDoms('prior').find(node => node.dataset.highlightId === 'prior');
                const updated = old.cloneNode(true) as HTMLElement;

                updated.className = 'updated-style';
                old.parentNode.replaceChild(updated, old);
            }
        });

        highlighter.remove('cover');
        expect(highlightedText('prior')).to.equal('4567');
        expect(highlighter.getDoms('prior').every(node => node.classList.contains('updated-style'))).to.be.true;
        highlighter.remove('prior');
        expect(document.body.innerHTML).to.equal(originalHtml);
    });

    it('removes only the selected ID in a multi-overlap chain', () => {
        restore('first', 1, 7);
        restore('middle', 1, 7);
        restore('zmiddle', 1, 7);
        restore('newest', 2, 5);

        highlighter.remove('middle');
        expect(highlightedText('zmiddle')).to.equal('123456');
        expect(highlightedText('first')).to.equal('123456');
        expect(highlighter.getDoms('middle')).to.have.lengthOf(0);

        highlighter.remove('newest');
        highlighter.remove('zmiddle');
        highlighter.remove('first');
        expect(document.body.innerHTML).to.equal(originalHtml);
    });
});
