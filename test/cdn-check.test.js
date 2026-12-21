'use strict';

const test = require( 'node:test' ),
	assert = require( 'node:assert/strict' ),
	fs = require( 'node:fs' ),
	path = require( 'node:path' ),
	{ parseLibraries, isNewer, report } = require( './cdn-check.js' );

test( 'parseLibraries finds each library of index.html once', function () {
	const libs = parseLibraries( fs.readFileSync( path.join( __dirname, '..', 'index.html' ), 'utf8' ) ),
		names = libs.map( ( l ) => l.name );
	assert.deepEqual( [ ...new Set( names ) ].sort(), [
		'bootstrap-icons', 'd3', 'jquery', 'leaflet', 'twitter-bootstrap'
	] );
	assert.deepEqual( libs.find( ( l ) => l.name === 'd3' ), { name: 'd3', version: '7.9.0', file: 'd3.min.js' } );
	assert.equal( libs.filter( ( l ) => l.name === 'leaflet' ).length, 1, 'css and js of one version' );
} );

test( 'isNewer compares versions numerically', function () {
	assert.ok( isNewer( '5.3.10', '5.3.8' ) );
	assert.ok( isNewer( '8.0.0', '7.9.0' ) );
	assert.ok( !isNewer( '7.9.0', '7.9.0' ) );
	assert.ok( !isNewer( '1.9.4', '1.10.0' ) );
	assert.ok( isNewer( '2.0', '1.9.9' ) );
} );

test( 'report lists only the libraries that are behind and is empty when all are current', function () {
	const libs = [
		{ name: 'd3', version: '7.9.0', latest: '8.0.0', mirrored: false },
		{ name: 'jquery', version: '3.7.1', latest: '3.7.1', mirrored: true },
		{ name: 'leaflet', version: '1.9.4', latest: '1.9.5', mirrored: true }
	];
	assert.match( report( libs ), /\| d3 \| 7\.9\.0 \| 8\.0\.0 \| not yet \|/ );
	assert.match( report( libs ), /\| leaflet \| 1\.9\.4 \| 1\.9\.5 \| yes \|/ );
	assert.doesNotMatch( report( libs ), /jquery/ );
	assert.equal( report( [ libs[ 1 ] ] ), '' );
} );
