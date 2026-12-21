'use strict';

var test = require( 'node:test' ),
	assert = require( 'node:assert/strict' ),
	app = require( './helpers.js' ),
	guess = app.guessTimezone;

/**
 * Make mock edits of a user who is only active in some hours of their local day.
 *
 * @param {number[]} localHours Hours (0-23) of the user's local day in which they edit
 * @param {number} n Number of edits, spread evenly over the hours and over 28 days
 * @param {number} offset Time zone of the user, in hours from UTC
 * @return {{timestamp: string}[]}
 */
function userEdits( localHours, n, offset ) {
	return Array.from( { length: n }, function ( v, i ) {
		var hour = localHours[ i % localHours.length ];
		return {
			timestamp: new Date( Date.UTC( 2024, 0, 1 + i % 28, hour - offset, i % 60 ) ).toISOString()
		};
	} );
}

/**
 * Hours of the day from one hour to another, both included, wrapping around midnight.
 *
 * @param {number} from
 * @param {number} to
 * @return {number[]}
 */
function hours( from, to ) {
	return Array.from( { length: ( to - from + 24 ) % 24 + 1 }, function ( v, i ) {
		return ( from + i ) % 24;
	} );
}

test( 'guessTimezone finds the time zone of a user who sleeps from midnight to 6', function () {
	var awake = hours( 7, 23 );
	[ -8, -5, 0, 1, 3, 5, 9, 12, -11 ].forEach( function ( offset ) {
		assert.equal( guess( userEdits( awake, 400, offset ) ).offset, offset, 'UTC' + offset );
	} );
} );

test( 'guessTimezone is within an hour for a user with a few night edits or a longer night', function () {
	var noisy = userEdits( hours( 8, 23 ), 400, 2 ).concat( userEdits( [ 2, 4 ], 12, 2 ) );
	// A night of eight hours is centered, and the quiet hours are assumed to start at midnight
	assert.ok( Math.abs( guess( noisy ).offset - 2 ) <= 1 );
	assert.ok( Math.abs( guess( userEdits( hours( 8, 23 ), 400, -6 ) ).offset + 6 ) <= 1 );
} );

test( 'guessTimezone reports the share of edits made in the quiet hours', function () {
	var result = guess( userEdits( hours( 7, 23 ), 400, 1 ).concat( userEdits( [ 3 ], 20, 1 ) ) );
	assert.equal( result.offset, 1 );
	assert.ok( result.share > 0.04 && result.share < 0.06, String( result.share ) );
} );

test( 'guessTimezone refuses to guess from too few edits', function () {
	assert.deepEqual( guess( userEdits( hours( 7, 23 ), 99, 1 ) ), { reason: 'few' } );
	assert.deepEqual( guess( [] ), { reason: 'few' } );
} );

test( 'guessTimezone refuses to guess when there is no quiet period', function () {
	assert.deepEqual( guess( userEdits( hours( 0, 23 ), 480, 0 ) ), { reason: 'unclear' } );
	// Busy all night, quiet in the afternoon only: not a convincing night
	assert.deepEqual( guess( userEdits( hours( 0, 11 ).concat( hours( 12, 15 ), hours( 16, 23 ), [ 0, 1, 2, 3 ] ), 480, 0 ) ), { reason: 'unclear' } );
} );

test( 'guessTimezone refuses to guess when there are two equally quiet periods', function () {
	// Active 6-11 and 18-23 UTC only: gaps at 0-5 and 12-17
	assert.deepEqual( guess( userEdits( hours( 6, 11 ).concat( hours( 18, 23 ) ), 400, 0 ) ), { reason: 'unclear' } );
} );

test( 'every offset the guess can return has a region and a handful of countries', function () {
	var offset;
	for ( offset = -11; offset <= 12; offset++ ) {
		assert.ok( app.timezoneRegions[ offset ], 'region for ' + offset );
		assert.match( app.timezoneRegions[ offset ][ 0 ], /^tz region [a-z-]+$/ );
		assert.ok( app.timezoneRegions[ offset ][ 1 ].length >= 1 && app.timezoneRegions[ offset ][ 1 ].length <= 4 );
		app.timezoneRegions[ offset ][ 1 ].forEach( function ( code ) {
			assert.match( code, /^[A-Z]{2}$/ );
		} );
	}
} );

test( 'filterByDateRange keeps the edits of the days in the range, both ends included', function () {
	var edits = [ '2024-01-31T23:59:59Z', '2024-02-01T00:00:00Z', '2024-02-15T12:00:00Z', '2024-02-29T23:59:59Z', '2024-03-01T00:00:00Z' ]
		.map( function ( timestamp ) {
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

test( 'countryName follows the language and falls back to the code', function () {
	assert.equal( new app.Localizer( 'en', null ).countryName( 'DE' ), 'Germany' );
	assert.equal( new app.Localizer( 'de', null ).countryName( 'DE' ), 'Deutschland' );
	assert.equal( new app.Localizer( 'en_US', null ).countryName( 'DE' ), 'DE' );
} );
