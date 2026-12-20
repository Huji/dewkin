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
