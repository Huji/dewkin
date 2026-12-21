'use strict';

/*
 * Report the front-end libraries that index.html loads from the Toolforge cdnjs mirror and that
 * are behind the latest npm release. Prints a Markdown report, or nothing if all are current.
 * Run by the "CDN libraries" workflow; see CONTRIBUTING.md.
 */

const fs = require( 'node:fs' ),
	path = require( 'node:path' ),
	MIRROR = 'https://tools-static.wmflabs.org/cdnjs/ajax/libs/',
	// cdnjs library names that differ from the npm package names
	NPM_NAMES = { 'twitter-bootstrap': 'bootstrap' };

/**
 * Find the libraries loaded from the mirror.
 *
 * @param {string} html Contents of index.html
 * @return {{name: string, version: string, file: string}[]} One entry per library and version
 *  (the first file loaded from it)
 */
function parseLibraries( html ) {
	const libs = new Map(),
		re = /tools-static\.wmflabs\.org\/cdnjs\/ajax\/libs\/([^/"']+)\/([^/"']+)\/([^"']+)/g;
	let m;
	while ( ( m = re.exec( html ) ) ) {
		libs.set( m[ 1 ] + '/' + m[ 2 ], { name: m[ 1 ], version: m[ 2 ], file: m[ 3 ] } );
	}
	return [ ...libs.values() ];
}

/**
 * Whether a version is newer than another, comparing dotted numbers.
 *
 * @param {string} latest
 * @param {string} current
 * @return {boolean}
 */
function isNewer( latest, current ) {
	const a = latest.split( '.' ).map( Number ),
		b = current.split( '.' ).map( Number );
	for ( let i = 0; i < Math.max( a.length, b.length ); i++ ) {
		if ( ( a[ i ] || 0 ) !== ( b[ i ] || 0 ) ) {
			return ( a[ i ] || 0 ) > ( b[ i ] || 0 );
		}
	}
	return false;
}

/**
 * Describe the libraries that are behind.
 *
 * @param {Object[]} libs Libraries with the `latest` version and whether the mirror has it
 * @return {string} Markdown, empty if all are current
 */
function report( libs ) {
	const behind = libs.filter( ( l ) => isNewer( l.latest, l.version ) );
	if ( !behind.length ) {
		return '';
	}
	return 'The following libraries loaded in `index.html` are behind their latest release:\n\n' +
		'| Library | In use | Latest | On the mirror |\n|---|---|---|---|\n' +
		behind.map( ( l ) => `| ${ l.name } | ${ l.version } | ${ l.latest } | ` +
			`${ l.mirrored ? 'yes' : 'not yet' } |` ).join( '\n' ) +
		'\n\nOnly versions on the [cdnjs mirror](https://cdnjs.toolforge.org/) can be used. ' +
		'Update the URLs in `index.html` and the matching devDependencies in `package.json`.\n';
}

/**
 * Look up the latest release and the mirror for each library.
 *
 * @param {{name: string, version: string, file: string}[]} libs
 * @return {Promise<Object[]>}
 */
function lookup( libs ) {
	return Promise.all( libs.map( async ( lib ) => {
		const pkg = NPM_NAMES[ lib.name ] || lib.name,
			res = await fetch( `https://registry.npmjs.org/${ pkg }/latest` );
		if ( !res.ok ) {
			throw new Error( `npm lookup of ${ pkg } failed: ${ res.status }` );
		}
		const latest = ( await res.json() ).version,
			head = await fetch( `${ MIRROR }${ lib.name }/${ latest }/${ lib.file }`, { method: 'HEAD' } );
		return Object.assign( {}, lib, { latest, mirrored: head.ok } );
	} ) );
}

if ( require.main === module ) {
	const html = fs.readFileSync( path.join( __dirname, '..', 'index.html' ), 'utf8' );
	lookup( parseLibraries( html ) ).then( ( libs ) => {
		process.stdout.write( report( libs ) );
	}, ( e ) => {
		process.stderr.write( e.message + '\n' );
		process.exitCode = 1;
	} );
}

module.exports = { parseLibraries, isNewer, report };
