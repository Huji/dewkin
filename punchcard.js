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

/**
 * Generate a GitHub-like punchcard.
 *
 * @param {number[][]} data Arrays in the form [day 0-6, hour 0-23, number of edits]
 * @param {string[]} weekdays From Sunday to Saturday
 * @param {Function} nedits Called with the number of edits represented by a circle,
 *  returns HTML for its tip
 */
window.charts.punchcard = function ( data, weekdays, nedits ) {
	'use strict';

	var container, style, w, h, pad, leftPad, svg, x, y, xAxis, yAxis, tip, maxR, r, hour;

	// Fit the width of the (visible) tab container; its panes may still be hidden
	container = document.getElementById( 'punchcard-chart' ).closest( '.tab-content' );
	style = window.getComputedStyle( container );
	w = Math.max(
		600,
		container.clientWidth - parseFloat( style.paddingLeft ) - parseFloat( style.paddingRight )
	);
	h = 450;
	pad = 30;
	leftPad = 110;

	svg = d3.select( '#punchcard-chart' )
		.append( 'svg' )
		.attr( 'width', w )
		.attr( 'height', h );

	x = d3.scale.linear().domain( [ 0, 23 ] ).range( [ leftPad, w - pad ] );
	y = d3.scale.linear().domain( [ 0, 6 ] ).range( [ pad, h - pad * 2 ] );

	/**
	 * Format an hour of the day, e.g. 12a or 3p.
	 *
	 * @param {number} d Hour 0-23
	 * @return {string}
	 */
	hour = function ( d ) {
		return ( d % 12 === 0 ? 12 : d % 12 ) + ( d > 11 ? 'p' : 'a' );
	};

	xAxis = d3.svg.axis().scale( x ).orient( 'bottom' )
		.ticks( 24 )
		.tickFormat( hour );

	yAxis = d3.svg.axis().scale( y ).orient( 'left' )
		.ticks( 7 )
		.tickFormat( function ( d ) {
			return weekdays[ d ];
		} );

	tip = d3.tip()
		.attr( 'class', 'svg-tip' )
		.offset( [ -10, 0 ] )
		.html( function ( d ) {
			return nedits( d[ 2 ] );
		} );

	svg.append( 'g' )
		.attr( 'class', 'axis x-axis' )
		.attr( 'transform', 'translate(0, ' + ( h - pad ) + ')' )
		.call( xAxis );

	svg.append( 'g' )
		.attr( 'class', 'axis y-axis' )
		.attr( 'transform', 'translate(' + ( leftPad - pad ) + ', 0)' )
		.call( yAxis );

	svg.call( tip );

	maxR = d3.max( data, function ( d ) {
		return d[ 2 ];
	} );

	r = d3.scale.sqrt()
		.domain( [ 0, maxR ] )
		.range( [ 0, 18 ] );

	$( 'li>a[href="#punchcard"]' ).on( 'shown.bs.tab', function () {
		svg.selectAll( 'circle' )
			.data( data )
			.enter()
			.append( 'circle' )
			.attr( 'cx', function ( d ) {
				return x( d[ 1 ] );
			} )
			.attr( 'cy', function ( d ) {
				return y( d[ 0 ] );
			} )
			.attr( 'r', 0 )
			.on( 'mouseover', tip.show )
			.on( 'mouseout', tip.hide )
			.transition()
			.duration( 250 )
			.attr( 'r', function ( d ) {
				return r( d[ 2 ] );
			} );
		window.charts.a11y( svg, 'circle', function ( d ) {
			return weekdays[ d[ 0 ] ] + ' ' + hour( d[ 1 ] ) + ': ' +
				d3.select( document.createElement( 'div' ) ).html( nedits( d[ 2 ] ) ).text();
		}, tip.show, tip.hide );
	} );
};
