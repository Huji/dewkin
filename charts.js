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
	 * Get the width available to a chart: that of the (visible) tab container, as its own
	 * pane may still be hidden.
	 *
	 * @param {string} id Id of the chart's element
	 * @param {number} min Smallest width
	 * @return {number}
	 */
	fit: function ( id, min ) {
		var container = document.getElementById( id ).closest( '.tab-content' ),
			style = window.getComputedStyle( container ),
			padding = parseFloat( style.paddingLeft ) + parseFloat( style.paddingRight );
		return Math.max( min, container.clientWidth - padding );
	},

	/**
	 * Stack the values of a stacked bar chart.
	 *
	 * @param {number[][]} rows One array of values per bar (e.g. edits per namespace of a month)
	 * @return {{x: number, y: number, y0: number}[][]} One array per series (namespace), with
	 *  the bar index, the value and the offset of the segment from the start of the bar
	 */
	stack: function ( rows ) {
		var offsets = rows.map( function () {
			return 0;
		} );
		return d3.range( rows.length ? rows[ 0 ].length : 0 ).map( function ( s ) {
			return rows.map( function ( row, x ) {
				var segment = { x: x, y: row[ s ], y0: offsets[ x ] };
				offsets[ x ] += row[ s ];
				return segment;
			} );
		} );
	},

	/**
	 * Create a tooltip that is shown next to the element it is called on.
	 *
	 * @param {Function} html Called with the datum, returns the HTML of the tooltip
	 * @param {boolean} [east] Show it to the right of the element, in a smaller size,
	 *  instead of above it
	 * @return {{show: Function, hide: Function}} Use as the mouseover/focus and
	 *  mouseout/blur handlers
	 */
	tip: function ( html, east ) {
		var el = d3.select( document.body ).append( 'div' )
			.attr( 'class', 'svg-tip' + ( east ? ' svg-tip-small e' : '' ) )
			.style( 'display', 'none' );
		return {
			/**
			 * Show the tooltip for the element this is called on.
			 *
			 * @param {Event} event
			 * @param {*} d Datum of the element
			 */
			show: function ( event, d ) {
				var box = this.getBoundingClientRect(),
					tipBox = el.html( html( d ) ).style( 'display', 'block' )
						.node().getBoundingClientRect(),
					left = east ? box.right + 6 : box.left + ( box.width - tipBox.width ) / 2,
					top = east ?
						box.top + ( box.height - tipBox.height ) / 2 :
						box.top - tipBox.height - 10;
				el.style( 'left', ( left + window.pageXOffset ) + 'px' )
					.style( 'top', ( top + window.pageYOffset ) + 'px' );
			},
			/**
			 * Hide the tooltip.
			 */
			hide: function () {
				el.style( 'display', 'none' );
			}
		};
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
			nodes = marks.nodes();
		svg.attr( 'role', 'group' ).attr( 'aria-label', link && link.textContent );
		marks
			.attr( 'role', 'img' )
			.attr( 'aria-label', label )
			.attr( 'tabindex', function ( d, i ) {
				return i === 0 ? 0 : -1;
			} )
			.on( 'focus', function ( event, d ) {
				marks.attr( 'tabindex', function () {
					return this === event.target ? 0 : -1;
				} );
				show.call( this, event, d );
			} )
			.on( 'blur', hide )
			.on( 'keydown', function ( event ) {
				var next = window.charts.nextIndex(
					event.key, nodes.indexOf( this ), nodes.length
				);
				if ( next !== -1 ) {
					event.preventDefault();
					nodes[ next ].focus();
				}
			} );
	}

};

} )();
