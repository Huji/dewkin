/**
 * DEep WiKi INspector (DEWKIN)
 * Copyright (C) 2013-2026 Ricordisamoa, Huji and contributors
 *
 * https://meta.wikimedia.org/wiki/User:Ricordisamoa
 * https://meta.wikimedia.org/wiki/User:Huji
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */
( function () {
'use strict';

window.charts = {

	/**
	 * Get the index of the mark to move to after a key press.
	 *
	 * @param {string} key KeyboardEvent key
	 * @param {number} i Index of the current mark
	 * @param {number} n Number of marks
	 * @return {number} New index, or -1 if the key does not move the focus
	 */
	nextIndex: function ( key, i, n ) {
		var step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ key ];
		if ( key === 'Home' ) {
			return 0;
		}
		if ( key === 'End' ) {
			return n - 1;
		}
		return step === undefined ? -1 : Math.max( 0, Math.min( n - 1, i + step ) );
	},

	/**
	 * Make a chart accessible: name it after its tab, give each mark a text alternative and
	 * let keyboard users move between marks with the arrow keys, Home and End (a single tab
	 * stop), showing the same tooltip as hovering.
	 *
	 * @param {Object} svg D3 selection of the chart's svg element
	 * @param {string} selector CSS selector for the marks, relative to the svg element
	 * @param {Function} label Called with the mark's datum, returns its text alternative
	 * @param {Function} show Called as a mouseover handler (also on focus)
	 * @param {Function} hide Called as a mouseout handler (also on blur)
	 */
	a11y: function ( svg, selector, label, show, hide ) {
		var node = svg.node(),
			pane = node.closest( '.tab-pane' ),
			link = pane && document.querySelector( 'a[href="#' + pane.id + '"]' ),
			marks = d3.selectAll( node.querySelectorAll( selector ) ),
			nodes = marks[ 0 ];
		svg.attr( 'role', 'group' ).attr( 'aria-label', link && link.textContent );
		marks
			.attr( 'role', 'img' )
			.attr( 'aria-label', label )
			.attr( 'tabindex', function ( d, i ) {
				return i === 0 ? 0 : -1;
			} )
			.on( 'focus', function ( d, i ) {
				marks.attr( 'tabindex', function ( dd, j ) {
					return i === j ? 0 : -1;
				} );
				show.call( this, d, i );
			} )
			.on( 'blur', hide )
			.on( 'keydown', function ( d, i ) {
				var next = window.charts.nextIndex( d3.event.key, i, nodes.length );
				if ( next !== -1 ) {
					d3.event.preventDefault();
					nodes[ next ].focus();
				}
			} );
	}

};

} )();
