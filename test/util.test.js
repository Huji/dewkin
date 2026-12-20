'use strict';

var test = require( 'node:test' ),
	assert = require( 'node:assert/strict' ),
	util = require( './helpers.js' ).util;

test( 'escapeHtml escapes markup and quotes', function () {
	assert.equal(
		util.escapeHtml( '<a href="x" title=\'y\'>&</a>' ),
		'&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;'
	);
	assert.equal( util.escapeHtml( 42 ), '42' );
} );

test( 'yearMonth uses UTC and pads the month', function () {
	assert.equal( util.yearMonth( new Date( Date.UTC( 2020, 0, 31, 23, 59 ) ) ), '2020/01' );
	assert.equal( util.yearMonth( new Date( Date.UTC( 2021, 10, 1 ) ) ), '2021/11' );
} );

test( 'allMonths lists every month from the given one until now', function () {
	var now = new Date(),
		thisMonth = util.yearMonth( now ),
		months = util.allMonths( ( now.getUTCFullYear() - 1 ) + '/11' );
	assert.equal( months[ 0 ], ( now.getUTCFullYear() - 1 ) + '/11' );
	assert.equal( months[ 1 ], ( now.getUTCFullYear() - 1 ) + '/12' );
	assert.equal( months[ months.length - 1 ], thisMonth );
	assert.equal( months.length, 2 + now.getUTCMonth() + 1 );
} );

test( 'colorFromNamespace falls back to grey', function () {
	assert.equal( util.colorFromNamespace( 0 ), '#FF5555' );
	assert.equal( util.colorFromNamespace( 99999 ), '#CCC' );
} );

test( 'pageUrl encodes title characters that would break the link', function () {
	var base = 'https://en.wikipedia.org/wiki/';
	assert.equal( util.pageUrl( base, 'What?' ), base + 'What%3F' );
	assert.equal( util.pageUrl( base, 'C# 100%' ), base + 'C%23_100%25' );
	assert.equal( util.pageUrl( base, 'User:A/b c' ), base + 'User:A/b_c' );
} );

/**
 * Wrap text in bidirectional isolates.
 *
 * @param {string} s
 * @return {string}
 */
function isolate( s ) {
	return '\u2068' + s + '\u2069';
}

test( 'namespaceName isolates names and labels the main namespace', function () {
	assert.equal( util.namespaceName( { id: 3, name: 'بحث_کاربر' }, '(اصلی)' ), isolate( 'بحث کاربر' ) );
	assert.equal( util.namespaceName( { id: 3, name: 'User talk' }, '(Main)' ), isolate( 'User talk' ) );
	assert.equal( util.namespaceName( { id: 0, name: '' }, '(Main)' ), isolate( '(Main)' ) );
} );
