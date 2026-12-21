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
( function () {
'use strict';

var dk = window.dewkin = window.dewkin || {},
	util = dk.util;

/**
 * Comparison function for sorting arrays of timestamp-based items.
 *
 * @param {{timestamp: string}} a
 * @param {{timestamp: string}} b
 * @return {-1|0|1} -1 if a < b, 1 if a > b, 0 otherwise
 */
function compareByTimestamp( a, b ) {
	var ts1 = new Date( a.timestamp ),
		ts2 = new Date( b.timestamp );
	return ( ts1 > ts2 ) - ( ts1 < ts2 );
}

/**
 * Append an item to the array stored under a key, creating it if needed.
 *
 * @param {Object<string, Array>} map
 * @param {string} key
 * @param {*} item
 */
function pushTo( map, key, item ) {
	( map[ key ] = map[ key ] || [] ).push( item );
}

/**
 * Group items by edit tag.
 *
 * @template {{tags?: string[]}} T
 * @param {T[]} array Array of items
 * @return {Object<string, T[]>} Map of tag to array of items
 */
function groupByTag( array ) {
	var contr = {};
	array.forEach( function ( e ) {
		( e.tags || [] ).forEach( function ( tag ) {
			pushTo( contr, tag, e );
		} );
	} );
	return contr;
}

/**
 * Group items by year & month.
 *
 * @template {{timestamp: string}} T
 * @param {T[]} array Array of timestamped items
 * @return {Object<string, T[]>} Map of year & month to array of items
 */
function groupByMonth( array ) {
	var firstMonth,
		contr = {},
		s = {};
	array.forEach( function ( e ) {
		var code = util.yearMonth( new Date( e.timestamp ) );
		if ( firstMonth === undefined || code < firstMonth ) {
			firstMonth = code;
		}
		pushTo( contr, code, e );
	} );
	util.allMonths( firstMonth ).forEach( function ( e ) {
		s[ e ] = contr[ e ] || [];
	} );
	return s;
}

/**
 * Group items by programming language.
 *
 * @template {{ns: number, title: string}} T
 * @param {T[]} array Array of items with namespace number and title
 * @return {Object<string, T[]>} Map of language identifier to array of items
 */
function groupByProgrammingLanguage( array ) {
	var contr = {};
	array.forEach( function ( c ) {
		var lang, m;
		if ( c.ns === 828 ) { // Scribunto modules
			lang = 'lua';
		} else if ( [ 2, 8 ].indexOf( c.ns ) !== -1 ) {
			m = c.title.toLowerCase().match( /\.(js|css)$/ );
			if ( m !== null ) {
				lang = m[ 1 ];
			} else if ( c.ns === 2 && /\.py$/.test( c.title ) ) {
				lang = 'py';
			}
		}
		if ( lang ) {
			pushTo( contr, lang, c );
		}
	} );
	return contr;
}

/**
 * Filter items by edit summary.
 *
 * @template {{comment: string}} T
 * @param {T[]} array Array of items with comment
 * @param {string} [summary] String for exact match, undefined to match any non-empty summary
 * @return {T[]} Filtered array
 */
function filterByEditSummary( array, summary ) {
	return array.filter( function ( e ) {
		return ( summary === undefined ? e.comment !== '' : e.comment === summary );
	} );
}

/**
 * Filter items by namespace number.
 *
 * @template {{ns: number}} T
 * @param {T[]} array Array of items with namespace number
 * @param {number|number[]} ns Namespace number(s)
 * @return {T[]} Filtered array
 */
function filterByNamespace( array, ns ) {
	return array.filter( function ( e ) {
		return Array.isArray( ns ) ? ( ns.indexOf( e.ns ) !== -1 ) : ( e.ns === ns );
	} );
}

/**
 * Keep the items made within a range of days, both ends included.
 *
 * @template {{timestamp: string}} T
 * @param {T[]} array Array of items with an ISO 8601 timestamp (UTC)
 * @param {string} from First day, as yyyy-mm-dd
 * @param {string} to Last day, as yyyy-mm-dd
 * @return {T[]} Filtered array
 */
function filterByDateRange( array, from, to ) {
	return array.filter( function ( e ) {
		var day = e.timestamp.slice( 0, 10 );
		return day >= from && day <= to;
	} );
}

/**
 * Group items by namespace number.
 *
 * @template {{ns: number}} T
 * @param {T[]} array Array of items with namespace number
 * @param {number[]} nsNumbers Array of namespace numbers
 * @param {boolean} alsoEmpty Whether to include namespaces with no occurrences
 * @return {Object<string, T[]>} Map of namespace number to array of items
 */
function groupByNamespace( array, nsNumbers, alsoEmpty ) {
	var contr = {};
	nsNumbers.forEach( function ( ns ) {
		var f = filterByNamespace( array, ns );
		if ( f.length > 0 || alsoEmpty === true ) {
			contr[ ns ] = f;
		}
	} );
	return contr;
}

/**
 * Group items by year & month, then by namespace number.
 *
 * @template {{ns: number, timestamp: string}} T
 * @param {T[]} array Array of items with namespace number and timestamp
 * @param {number[]} nsNumbers Array of namespace numbers
 * @return {Object<string, Object<string, T[]>>} Map of year & month to map of
 *  namespace number to array of items
 */
function groupByMonthAndNamespace( array, nsNumbers ) {
	var contr = {};
	$.each( groupByMonth( array ), function ( k, v ) {
		contr[ k ] = groupByNamespace( v, nsNumbers, true );
	} );
	return contr;
}

/**
 * Get the (at most) 30 most frequent values with their number of occurrences.
 *
 * @param {string[]} values
 * @return {[Array<[string, number]>, boolean]} Pairs of value and count sorted by count in
 *  descending order, and whether there were more than 30 distinct values
 */
function topCounts( values ) {
	var counts = {},
		pairs;
	values.forEach( function ( v ) {
		counts[ v ] = ( counts[ v ] || 0 ) + 1;
	} );
	pairs = Object.keys( counts ).sort( function ( a, b ) {
		return counts[ b ] - counts[ a ];
	} ).map( function ( v ) {
		return [ v, counts[ v ] ];
	} );
	return [ pairs.slice( 0, 30 ), pairs.length > 30 ];
}

/**
 * Get the (at most) 30 titles with the highest number of occurrences.
 *
 * @template {{title: string}} T
 * @param {T[]} array Array of items with title
 * @return {[Object<string, number>, boolean]} Map of title to occurrence count sorted by
 *  value in descending order, and whether more than 30 unique titles were found
 */
function topEdited( array ) {
	var top = topCounts( array.map( function ( e ) {
			return e.title;
		} ) ),
		sortedOccurr = {};
	top[ 0 ].forEach( function ( pair ) {
		sortedOccurr[ pair[ 0 ] ] = pair[ 1 ];
	} );
	return [ sortedOccurr, top[ 1 ] ];
}

/**
 * Get data suitable for a punchcard chart.
 *
 * @template {{timestamp: string}} T
 * @param {T[]} array Array of timestamped items
 * @return {[number, number, number][]} Arrays in the form [day 0-6, hour 0-23, number of edits]
 */
function toPunchcard( array ) {
	var d, h,
		data = [];

	for ( d = 0; d < 7; d++ ) {
		for ( h = 0; h < 24; h++ ) {
			data.push( [ d, h, 0 ] );
		}
	}

	array.forEach( function ( e ) {
		var date = new Date( e.timestamp );

		data[ date.getUTCDay() * 24 + date.getUTCHours() ][ 2 ]++;
	} );

	return data;
}

/**
 * Compute the longest sequence of consecutive days with at least one occurrence each.
 *
 * @template {{timestamp: string}} T
 * @param {T[]} array Array of timestamped items
 * @return {[number, number]|[]} The start and end date of one of the longest streaks,
 *  or empty if none can be found
 */
function longestStreak( array ) {
	var best = [],
		start,
		last,
		cc = array.slice(),
		/**
		 * Whether two day timestamps are the same day or consecutive days.
		 *
		 * @param {number} d1 Earlier timestamp
		 * @param {number} d2 Later timestamp
		 * @return {boolean}
		 */
		sameOrNext = function ( d1, d2 ) {
			return d1 === d2 || ( d2 - d1 === 86400000 );
		},
		/**
		 * Remember the current run of days if it spans at least two days and is the longest so far.
		 */
		closeStreak = function () {
			if ( last > start && ( best.length === 0 || last - start > best[ 1 ] - best[ 0 ] ) ) {
				best = [ start, last ];
			}
		};
	cc.sort( compareByTimestamp );
	cc.forEach( function ( ct ) {
		var d = new Date( ct.timestamp ).setUTCHours( 0, 0, 0, 0 );
		if ( start === undefined ) {
			start = d;
		} else if ( !sameOrNext( last, d ) ) {
			closeStreak();
			start = d;
		}
		last = d;
	} );
	if ( start !== undefined ) {
		// The last run is still going on at the last edit
		closeStreak();
	}
	return best;
}

dk.pushTo = pushTo;
dk.compareByTimestamp = compareByTimestamp;
dk.groupByTag = groupByTag;
dk.groupByMonth = groupByMonth;
dk.groupByProgrammingLanguage = groupByProgrammingLanguage;
dk.filterByEditSummary = filterByEditSummary;
dk.filterByNamespace = filterByNamespace;
dk.filterByDateRange = filterByDateRange;
dk.groupByNamespace = groupByNamespace;
dk.groupByMonthAndNamespace = groupByMonthAndNamespace;
dk.topEdited = topEdited;
dk.topCounts = topCounts;
dk.toPunchcard = toPunchcard;
dk.longestStreak = longestStreak;

} )();
