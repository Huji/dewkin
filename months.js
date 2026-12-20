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
 * Generate a stacked bar chart for months.
 *
 * @param {Array[]} data Arrays in which the first item is a month code
 *  (yyyy/mm) and the second one is an array containing the number of edits
 *  in each namespace sorted by namespace id
 * @param {string[]} namespaces Namespace names sorted by namespace id
 * @param {string[]} colors Namespace colors sorted by namespace id
 */
window.charts.months = function ( data, namespaces, colors ) {
	'use strict';

	var container, style, m, margin, width, step, paddingInner, paddingOuter, height,
		layers, yStackMax, x, y, xAxis, yAxis, yAxis2,
		tip, svg, layer;

	m = data.length;

	margin = {
		top: 40,
		right: 200,
		bottom: 30,
		left: 90
	};
	// Fit the width of the (visible) tab container; its panes may still be hidden
	container = document.getElementById( 'month-chart' ).closest( '.tab-content' );
	style = window.getComputedStyle( container );
	width = Math.max(
		300,
		container.clientWidth - parseFloat( style.paddingLeft ) - parseFloat( style.paddingRight )
	) - margin.left - margin.right;
	step = 24;
	paddingInner = 5;
	paddingOuter = 12;
	height = step * m - paddingInner + paddingOuter * 2;

	layers = window.charts.stack( data.map( function ( row ) {
		return row[ 1 ];
	} ) ).map( function ( series, d ) {
		return series.map( function ( point ) {
			point.ns = namespaces[ d ];
			return point;
		} );
	} );

	yStackMax = d3.max( layers, function ( l ) {
			return d3.max( l, function ( d ) {
				return d.y0 + d.y;
			} );
		} );

	x = d3.scaleLinear()
		.domain( [ 0, yStackMax ] )
		.range( [ 0, width ] );

	y = d3.scaleBand()
		.domain( d3.range( m ) )
		.range( [ 0, height ] )
		.round( true )
		.paddingInner( paddingInner / step )
		.paddingOuter( paddingOuter / step );

	xAxis = d3.axisBottom( x );

	// year and month number
	yAxis = d3.axisLeft( y )
		.tickFormat( function ( d ) {
			return data[ d ][ 0 ];
		} );

	// total month count
	yAxis2 = d3.axisLeft( y )
		.tickFormat( function ( d ) {
			return d3.sum( data[ d ][ 1 ] );
		} );

	tip = window.charts.tip( function ( d ) {
		return d3.select( document.createElement( 'div' ) ).text( d.ns ).html() + ': ' + d.y;
	}, true );

	svg = d3.select( '#month-chart' )
			.append( 'svg' )
			.attr( 'width', width + margin.left + margin.right )
			.attr( 'height', height + margin.top + margin.bottom )
		.append( 'g' )
			.attr( 'transform', 'translate(' + margin.left + ',' + margin.top + ')' );

	svg.append( 'g' )
			.attr( 'class', 'x axis' )
			.attr( 'transform', 'translate(0,' + height + ')' )
			.call( xAxis );

	svg.append( 'g' )
			.attr( 'class', 'y axis noticks' )
			.attr( 'text-anchor', 'end' )
			.attr( 'transform', 'translate(-35)' )
			.call( yAxis );

	svg.append( 'g' )
			.attr( 'class', 'y axis' )
			.call( yAxis2 );

	layer = svg.selectAll( '.layer' )
		.data( layers )
	.enter().append( 'g' )
		.attr( 'class', 'layer' )
		.attr( 'fill', function ( d, i ) {
			return colors[ i ];
		} );

	layer.selectAll( '.bar' )
			.data( function ( d ) {
				return d;
			} )
		.enter().append( 'rect' )
			.attr( 'class', 'bar' )
			.attr( 'y', function ( d ) {
				return y( d.x );
			} )
			.attr( 'x', function ( d ) {
				return x( d.y0 );
			} )
			.attr( 'height', y.bandwidth() )
			.attr( 'width', function ( d ) {
				return x( d.y );
			} )
			.on( 'mouseover', tip.show )
			.on( 'mouseout', tip.hide );

	window.charts.a11y( d3.select( '#month-chart svg' ), '.bar', function ( d ) {
		return data[ d.x ][ 0 ] + ' ' + d.ns + ': ' + d.y;
	}, tip.show, tip.hide );

};
