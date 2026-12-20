'use strict';

var test = require( 'node:test' ),
	assert = require( 'node:assert/strict' );

require( './helpers.js' );

test( 'nextIndex moves with the arrow keys and stays within the marks', function () {
	var next = global.window.charts.nextIndex;
	assert.equal( next( 'ArrowRight', 2, 5 ), 3 );
	assert.equal( next( 'ArrowDown', 2, 5 ), 3 );
	assert.equal( next( 'ArrowLeft', 2, 5 ), 1 );
	assert.equal( next( 'ArrowUp', 2, 5 ), 1 );
	assert.equal( next( 'ArrowLeft', 0, 5 ), 0 );
	assert.equal( next( 'ArrowRight', 4, 5 ), 4 );
} );

test( 'nextIndex jumps with Home and End and ignores other keys', function () {
	var next = global.window.charts.nextIndex;
	assert.equal( next( 'Home', 3, 5 ), 0 );
	assert.equal( next( 'End', 1, 5 ), 4 );
	assert.equal( next( 'Tab', 1, 5 ), -1 );
} );

/**
 * Stand-in for d3.range.
 *
 * @param {number} n
 * @return {number[]} 0 to n - 1
 */
function range( n ) {
	return Array.from( { length: n }, function ( v, i ) {
		return i;
	} );
}

test( 'stack offsets each segment by the ones before it in the same bar', function () {
	var layers;
	global.d3 = { range: range };
	layers = global.window.charts.stack( [ [ 1, 2, 3 ], [ 0, 4, 1 ] ] );
	delete global.d3;
	assert.equal( layers.length, 3 );
	assert.deepEqual( layers[ 0 ], [ { x: 0, y: 1, y0: 0 }, { x: 1, y: 0, y0: 0 } ] );
	assert.deepEqual( layers[ 2 ], [ { x: 0, y: 3, y0: 3 }, { x: 1, y: 1, y0: 4 } ] );
} );
