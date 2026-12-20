'use strict';

var test = require( 'node:test' ),
	assert = require( 'node:assert/strict' ),
	helpers = require( './helpers.js' ),
	MediaWikiApi = helpers.MediaWikiApi,
	DataGetter = helpers.DataGetter;

/**
 * Replace $.ajax and setTimeout with fakes.
 *
 * @param {Array} responses In order: { data } on success, { status, retryAfter } on failure
 * @return {{requests: Object[], delays: number[]}}
 */
function fakeNetwork( responses ) {
	var state = { requests: [], delays: [] };
	/**
	 * @param options
	 */
	global.$.ajax = function ( options ) {
		var response = responses.shift();
		state.requests.push( options );
		return {
			/**
			 * @param ok
			 * @param fail
			 */
			then: function ( ok, fail ) {
				if ( response.data ) {
					ok( response.data );
				} else {
					fail( {
						status: response.status,
						/**
						 *
						 */
						getResponseHeader: function () {
							return response.retryAfter;
						}
					} );
				}
			}
		};
	};
	/**
	 * @param fn
	 * @param ms
	 */
	global.setTimeout = function ( fn, ms ) {
		state.delays.push( ms );
		fn();
	};
	return state;
}

test( 'get sends JSON requests with origin=* and Api-User-Agent', async function () {
	var api = new MediaWikiApi( 'https://example.org/w/api.php' ),
		net = fakeNetwork( [ { data: { ok: true } } ] ),
		result = await api.get( { action: 'query' } );
	assert.deepEqual( result, { ok: true } );
	assert.equal( net.requests[ 0 ].dataType, 'json' );
	assert.equal( net.requests[ 0 ].url, 'https://example.org/w/api.php' );
	assert.equal( net.requests[ 0 ].data.origin, '*' );
	assert.equal( net.requests[ 0 ].data.action, 'query' );
	assert.match( net.requests[ 0 ].headers[ 'Api-User-Agent' ], /^DEWKIN\// );
} );

test( 'get retries throttled requests, honoring Retry-After', async function () {
	var api = new MediaWikiApi( 'https://example.org/w/api.php' ),
		net = fakeNetwork( [
			{ status: 429, retryAfter: '7' },
			{ status: 503 },
			{ data: { ok: true } }
		] ),
		result = await api.get( {} );
	assert.deepEqual( result, { ok: true } );
	assert.equal( net.requests.length, 3 );
	// Retry-After first, then exponential backoff
	assert.deepEqual( net.delays, [ 7000, 4000 ] );
} );

test( 'get reports the wait through onRetry', async function () {
	var api = new MediaWikiApi( 'https://example.org/w/api.php' ),
		seen = [];
	fakeNetwork( [ { status: 429, retryAfter: '3' }, { data: {} } ] );
	/**
	 * @param seconds
	 */
	MediaWikiApi.onRetry = function ( seconds ) {
		seen.push( seconds );
	};
	await api.get( {} );
	MediaWikiApi.onRetry = null;
	assert.deepEqual( seen, [ 3 ] );
} );

test( 'get gives up after the maximum number of retries', async function () {
	var api = new MediaWikiApi( 'https://example.org/w/api.php' ),
		failures = [],
		i,
		net;
	for ( i = 0; i <= MediaWikiApi.maxRetries; i++ ) {
		failures.push( { status: 429 } );
	}
	net = fakeNetwork( failures );
	await assert.rejects( api.get( {} ), function ( jqXHR ) {
		return jqXHR.status === 429;
	} );
	assert.equal( net.requests.length, MediaWikiApi.maxRetries + 1 );
} );

test( 'get does not retry other errors', async function () {
	var api = new MediaWikiApi( 'https://example.org/w/api.php' ),
		net = fakeNetwork( [ { status: 404 } ] );
	await assert.rejects( api.get( {} ) );
	assert.equal( net.requests.length, 1 );
} );

test( 'get caps the wait at one minute', async function () {
	var api = new MediaWikiApi( 'https://example.org/w/api.php' ),
		net = fakeNetwork( [ { status: 429, retryAfter: '3600' }, { data: {} } ] );
	await api.get( {} );
	assert.deepEqual( net.delays, [ 60000 ] );
} );

test( 'get rejects a successful response that carries an API error', async function () {
	var api = new MediaWikiApi( 'https://example.org/w/api.php' ),
		net = fakeNetwork( [ { data: { error: { code: 'badvalue' } } } ] );
	await assert.rejects( api.get( {} ), { code: 'badvalue' } );
	assert.equal( net.requests.length, 1 );
} );

test( 'rightsLog follows continuation and drops entries without group changes', async function () {
	var calls = [],
		pages = [
			{ query: { logevents: [ { params: { oldgroups: [], newgroups: [ 'sysop' ] } }, { params: {} } ] },
				continue: { lecontinue: 'x' } },
			{ query: { logevents: [ { params: { oldgroups: [ 'sysop' ], newgroups: [] } } ] } }
		],
		getter = new DataGetter( {
			localApi: {
				/**
				 * @param params
				 */
				get: function ( params ) {
					calls.push( params );
					return Promise.resolve( pages.shift() );
				}
			}
		} ),
		events = await getter.rightsLog();
	assert.equal( events.length, 2 );
	assert.equal( calls[ 1 ].lecontinue, 'x' );
	assert.equal( calls[ 1 ].letype, 'rights' );
} );
