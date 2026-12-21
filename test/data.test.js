'use strict';

var test = require( 'node:test' ),
	assert = require( 'node:assert/strict' ),
	app = require( './helpers.js' );

/**
 * Build a fake contribution.
 *
 * @param {string} timestamp
 * @param {Object} [extra] Other properties
 * @return {Object}
 */
function edit( timestamp, extra ) {
	return Object.assign( { timestamp: timestamp, ns: 0, title: 'Page', comment: '', tags: [] }, extra );
}

test( 'compareByTimestamp orders by date', function () {
	assert.equal( app.compareByTimestamp( edit( '2020-01-01T00:00:00Z' ), edit( '2020-01-02T00:00:00Z' ) ), -1 );
	assert.equal( app.compareByTimestamp( edit( '2020-01-02T00:00:00Z' ), edit( '2020-01-01T00:00:00Z' ) ), 1 );
	assert.equal( app.compareByTimestamp( edit( '2020-01-01T00:00:00Z' ), edit( '2020-01-01T00:00:00Z' ) ), 0 );
} );

test( 'longestStreak finds the longest run of consecutive days', function () {
	var streak = app.longestStreak( [
		edit( '2020-01-01T10:00:00Z' ),
		edit( '2020-01-01T23:00:00Z' ),
		edit( '2020-01-02T08:00:00Z' ),
		edit( '2020-01-03T08:00:00Z' ),
		edit( '2020-01-10T08:00:00Z' ),
		edit( '2020-01-11T08:00:00Z' )
	] );
	assert.deepEqual( streak, [ Date.UTC( 2020, 0, 1 ), Date.UTC( 2020, 0, 3 ) ] );
} );

test( 'longestStreak uses UTC days whatever the time zone of the viewer', function () {
	var streak;
	// 2020-01-01 23:00Z and 2020-01-02 01:00Z are the same day in Los Angeles, but two UTC days
	process.env.TZ = 'America/Los_Angeles';
	try {
		streak = app.longestStreak( [ edit( '2020-01-01T23:00:00Z' ), edit( '2020-01-02T01:00:00Z' ) ] );
	} finally {
		process.env.TZ = 'UTC';
	}
	assert.deepEqual( streak, [ Date.UTC( 2020, 0, 1 ), Date.UTC( 2020, 0, 2 ) ] );
} );

test( 'longestStreak sorts its input and does not modify it', function () {
	var input = [ edit( '2020-01-03T08:00:00Z' ), edit( '2020-01-01T08:00:00Z' ), edit( '2020-01-02T08:00:00Z' ) ],
		streak = app.longestStreak( input );
	assert.deepEqual( streak, [ Date.UTC( 2020, 0, 1 ), Date.UTC( 2020, 0, 3 ) ] );
	assert.equal( input[ 0 ].timestamp, '2020-01-03T08:00:00Z' );
} );

test( 'longestStreak counts a streak that is still going on at the last edit', function () {
	assert.deepEqual(
		app.longestStreak( [
			edit( '2020-01-01T08:00:00Z' ),
			edit( '2020-01-05T08:00:00Z' ),
			edit( '2020-01-06T08:00:00Z' ),
			edit( '2020-01-07T08:00:00Z' )
		] ),
		[ Date.UTC( 2020, 0, 5 ), Date.UTC( 2020, 0, 7 ) ]
	);
} );

test( 'longestStreak starts a new streak with the edit that broke the previous one', function () {
	assert.deepEqual(
		app.longestStreak( [
			edit( '2020-01-01T08:00:00Z' ),
			edit( '2020-01-02T08:00:00Z' ),
			edit( '2020-01-05T08:00:00Z' ),
			edit( '2020-01-06T08:00:00Z' ),
			edit( '2020-01-07T08:00:00Z' ),
			edit( '2020-01-20T08:00:00Z' )
		] ),
		[ Date.UTC( 2020, 0, 5 ), Date.UTC( 2020, 0, 7 ) ]
	);
} );

test( 'longestStreak keeps the earliest of equally long streaks', function () {
	assert.deepEqual(
		app.longestStreak( [
			edit( '2020-01-01T08:00:00Z' ),
			edit( '2020-01-02T08:00:00Z' ),
			edit( '2020-01-10T08:00:00Z' ),
			edit( '2020-01-11T08:00:00Z' )
		] ),
		[ Date.UTC( 2020, 0, 1 ), Date.UTC( 2020, 0, 2 ) ]
	);
} );

test( 'longestStreak returns an empty array without a multi-day streak', function () {
	assert.deepEqual( app.longestStreak( [ edit( '2020-01-01T08:00:00Z' ), edit( '2020-01-01T09:00:00Z' ) ] ), [] );
	assert.deepEqual( app.longestStreak( [ edit( '2020-01-01T08:00:00Z' ), edit( '2020-01-09T09:00:00Z' ) ] ), [] );
} );

test( 'longestStreak returns an empty array without contributions', function () {
	assert.deepEqual( app.longestStreak( [] ), [] );
} );

test( 'groupByTag groups edits under each of their tags', function () {
	var a = edit( '2020-01-01T00:00:00Z', { tags: [ 'mobile edit', 'visualeditor' ] } ),
		b = edit( '2020-01-02T00:00:00Z', { tags: [ 'mobile edit' ] } ),
		c = edit( '2020-01-03T00:00:00Z', { tags: undefined } ),
		groups = app.groupByTag( [ a, b, c ] );
	assert.deepEqual( groups[ 'mobile edit' ], [ a, b ] );
	assert.deepEqual( groups.visualeditor, [ a ] );
	assert.deepEqual( Object.keys( groups ).sort(), [ 'mobile edit', 'visualeditor' ] );
} );

test( 'groupByProgrammingLanguage recognises scripts, styles, modules and Python', function () {
	var js = edit( 'x', { ns: 2, title: 'User:A/common.js' } ),
		css = edit( 'x', { ns: 8, title: 'MediaWiki:Common.CSS' } ),
		lua = edit( 'x', { ns: 828, title: 'Module:Foo' } ),
		py = edit( 'x', { ns: 2, title: 'User:A/bot.py' } ),
		other = edit( 'x', { ns: 0, title: 'Article.js' } ),
		groups = app.groupByProgrammingLanguage( [ js, css, lua, py, other ] );
	assert.deepEqual( groups, { js: [ js ], css: [ css ], lua: [ lua ], py: [ py ] } );
} );

test( 'filterByEditSummary keeps edits with a summary, or an exact one', function () {
	var a = edit( 'x', { comment: '' } ),
		b = edit( 'x', { comment: 'fix' } ),
		c = edit( 'x', { comment: 'typo' } );
	assert.deepEqual( app.filterByEditSummary( [ a, b, c ] ), [ b, c ] );
	assert.deepEqual( app.filterByEditSummary( [ a, b, c ], 'fix' ), [ b ] );
	assert.deepEqual( app.filterByEditSummary( [ a, b, c ], '' ), [ a ] );
} );

test( 'filterByNamespace accepts one namespace or a list', function () {
	var a = edit( 'x', { ns: 0 } ),
		b = edit( 'x', { ns: 6 } ),
		c = edit( 'x', { ns: 1 } );
	assert.deepEqual( app.filterByNamespace( [ a, b, c ], 6 ), [ b ] );
	assert.deepEqual( app.filterByNamespace( [ a, b, c ], [ 0, 6 ] ), [ a, b ] );
} );

test( 'groupByNamespace omits empty namespaces unless asked', function () {
	var a = edit( 'x', { ns: 0 } );
	assert.deepEqual( app.groupByNamespace( [ a ], [ 0, 1 ] ), { 0: [ a ] } );
	assert.deepEqual( app.groupByNamespace( [ a ], [ 0, 1 ], true ), { 0: [ a ], 1: [] } );
} );

test( 'groupByMonth fills the months without edits up to now', function () {
	var now = new Date(),
		thisMonth = app.util.yearMonth( now ),
		last = new Date( Date.UTC( now.getUTCFullYear(), now.getUTCMonth() - 2, 15 ) ),
		a = edit( last.toISOString() ),
		b = edit( now.toISOString() ),
		groups = app.groupByMonth( [ a, b ] ),
		months = Object.keys( groups );
	assert.equal( months.length, 3 );
	assert.equal( months[ 0 ], app.util.yearMonth( last ) );
	assert.equal( months[ 2 ], thisMonth );
	assert.deepEqual( groups[ months[ 0 ] ], [ a ] );
	assert.deepEqual( groups[ months[ 1 ] ], [] );
	assert.deepEqual( groups[ thisMonth ], [ b ] );
} );

test( 'groupByMonthAndNamespace groups every month by namespace', function () {
	var now = new Date(),
		a = edit( now.toISOString(), { ns: 1 } ),
		groups = app.groupByMonthAndNamespace( [ a ], [ 0, 1 ] );
	assert.deepEqual( groups[ app.util.yearMonth( now ) ], { 0: [], 1: [ a ] } );
} );

test( 'topEdited ranks titles by edit count', function () {
	var result = app.topEdited( [
		edit( 'x', { title: 'B' } ),
		edit( 'x', { title: 'A' } ),
		edit( 'x', { title: 'A' } )
	] );
	assert.deepEqual( Object.keys( result[ 0 ] ), [ 'A', 'B' ] );
	assert.deepEqual( result[ 0 ], { A: 2, B: 1 } );
	assert.equal( result[ 1 ], false );
} );

test( 'topEdited keeps 30 titles and reports overflow', function () {
	var i,
		edits = [];
	for ( i = 0; i < 31; i++ ) {
		edits.push( edit( 'x', { title: 'Page ' + i } ) );
	}
	assert.equal( Object.keys( app.topEdited( edits )[ 0 ] ).length, 30 );
	assert.equal( app.topEdited( edits )[ 1 ], true );
} );

test( 'toPunchcard counts edits per UTC weekday and hour', function () {
	// 2020-01-05 was a Sunday
	var data = app.toPunchcard( [
		edit( '2020-01-05T00:30:00Z' ),
		edit( '2020-01-05T00:45:00Z' ),
		edit( '2020-01-06T23:00:00Z' )
	] );
	assert.equal( data.length, 7 * 24 );
	assert.deepEqual( data[ 0 ], [ 0, 0, 2 ] );
	assert.deepEqual( data[ 1 * 24 + 23 ], [ 1, 23, 1 ] );
	assert.equal( data.reduce( function ( sum, cell ) {
		return sum + cell[ 2 ];
	}, 0 ), 3 );
} );

test( 'pushTo creates the array on first use and then appends', function () {
	var map = {};
	app.pushTo( map, 'a', 1 );
	app.pushTo( map, 'a', 2 );
	app.pushTo( map, 'b', 3 );
	assert.deepEqual( map, { a: [ 1, 2 ], b: [ 3 ] } );
} );

test( 'every module registers its public names on window.dewkin', function () {
	[ 'util', 'pushTo', 'longestStreak', 'MediaWikiApi', 'DataGetter', 'Localizer' ].forEach( function ( name ) {
		assert.ok( app[ name ], name );
	} );
} );

test( 'topCounts ranks values, keeps numeric-looking ones in order and reports overflow', function () {
	var values = [ 'b', '2', 'b', '10', '10', '10' ].concat( Array.from( { length: 30 }, function ( v, i ) {
		return 'x' + i;
	} ) );
	assert.deepEqual( app.topCounts( [ 'b', '2', 'b', '10', '10', '10' ] ), [ [ [ '10', 3 ], [ 'b', 2 ], [ '2', 1 ] ], false ] );
	assert.equal( app.topCounts( values )[ 0 ].length, 30 );
	assert.equal( app.topCounts( values )[ 1 ], true );
} );

test( 'filterByDateRange keeps the edits of the days in the range, both ends included', function () {
	var edits = [
		'2024-01-31T23:59:59Z', '2024-02-01T00:00:00Z', '2024-02-15T12:00:00Z',
		'2024-02-29T23:59:59Z', '2024-03-01T00:00:00Z'
	].map( function ( timestamp ) {
		return { timestamp: timestamp };
	} );
	assert.deepEqual(
		app.filterByDateRange( edits, '2024-02-01', '2024-02-29' ).map( function ( e ) {
			return e.timestamp;
		} ),
		[ '2024-02-01T00:00:00Z', '2024-02-15T12:00:00Z', '2024-02-29T23:59:59Z' ]
	);
	assert.deepEqual( app.filterByDateRange( edits, '2024-02-29', '2024-02-01' ), [] );
} );
