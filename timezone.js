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
	/**
	 * Number of consecutive hours assumed to be spent asleep: midnight to 5:59 local time.
	 *
	 * @type {number}
	 */
	QUIET_HOURS = 6,
	/**
	 * Fewer edits than this are not enough to tell when the user is asleep.
	 *
	 * @type {number}
	 */
	MIN_EDITS = 100,
	/**
	 * Largest share of the edits that may fall in the quiet hours for the pattern to be clear.
	 *
	 * @type {number}
	 */
	MAX_QUIET_SHARE = 0.08,
	/**
	 * How much larger the share of edits in the next quietest period elsewhere in the day must
	 * be than in the quietest one for the latter to stand out.
	 *
	 * @type {number}
	 */
	MIN_CONTRAST = 0.05,
	/**
	 * Standard time offsets from UTC, in hours, mapped to the message key of a region name
	 * and a handful of countries (ISO 3166 codes) there. Offsets of half hours, such as
	 * India's, fall between two entries and are listed in both.
	 *
	 * @type {Object<number, [string, string[]]>}
	 */
	regions = {
		'-11': [ 'tz region pacific', [ 'WS', 'AS', 'NU' ] ],
		'-10': [ 'tz region pacific', [ 'US', 'PF', 'CK' ] ],
		'-9': [ 'tz region north-america', [ 'US' ] ],
		'-8': [ 'tz region north-america', [ 'US', 'CA', 'MX' ] ],
		'-7': [ 'tz region north-america', [ 'US', 'CA', 'MX' ] ],
		'-6': [ 'tz region north-america', [ 'US', 'MX', 'CA', 'GT' ] ],
		'-5': [ 'tz region north-america', [ 'US', 'CA', 'CO', 'PE' ] ],
		'-4': [ 'tz region south-america', [ 'BR', 'VE', 'BO', 'CL' ] ],
		'-3': [ 'tz region south-america', [ 'BR', 'AR', 'UY', 'CL' ] ],
		'-2': [ 'tz region atlantic', [ 'BR', 'GS' ] ],
		'-1': [ 'tz region atlantic', [ 'CV', 'PT', 'GL' ] ],
		0: [ 'tz region western-europe', [ 'GB', 'IE', 'PT', 'GH' ] ],
		1: [ 'tz region central-europe', [ 'DE', 'FR', 'IT', 'PL' ] ],
		2: [ 'tz region eastern-europe', [ 'UA', 'FI', 'EG', 'ZA' ] ],
		3: [ 'tz region middle-east', [ 'RU', 'TR', 'SA', 'KE' ] ],
		4: [ 'tz region middle-east', [ 'AE', 'AZ', 'OM', 'RU' ] ],
		5: [ 'tz region south-asia', [ 'IN', 'PK', 'UZ' ] ],
		6: [ 'tz region south-asia', [ 'IN', 'BD', 'KZ' ] ],
		7: [ 'tz region southeast-asia', [ 'TH', 'VN', 'ID', 'KH' ] ],
		8: [ 'tz region east-asia', [ 'CN', 'SG', 'PH', 'AU' ] ],
		9: [ 'tz region east-asia', [ 'JP', 'KR', 'ID' ] ],
		10: [ 'tz region oceania', [ 'AU', 'PG', 'RU' ] ],
		11: [ 'tz region oceania', [ 'SB', 'NC', 'AU' ] ],
		12: [ 'tz region oceania', [ 'NZ', 'FJ' ] ]
	};

/**
 * Count the edits in each hour of the day (UTC).
 *
 * @param {{timestamp: string}[]} edits
 * @return {number[]} 24 counts, from midnight
 */
function hourCounts( edits ) {
	var counts = Array.from( { length: 24 }, function () {
		return 0;
	} );
	edits.forEach( function ( e ) {
		counts[ new Date( e.timestamp ).getUTCHours() ]++;
	} );
	return counts;
}

/**
 * Guess the time zone of a user from the hours in which they never edit.
 *
 * People mostly sleep at night, so the quietest six consecutive hours of the day (UTC) are
 * assumed to be midnight to 6 AM local time. When a longer stretch is equally quiet, the
 * middle one of those windows is used. No guess is made if there are too few edits, if even
 * the quietest hours are busy (e.g. a bot or a team sharing an account), or if there is
 * another quiet period elsewhere in the day that is nearly as quiet, because the sleep
 * period cannot then be told from other gaps. The result can be an hour off for people with
 * a longer or later night, and daylight saving time blurs it further.
 *
 * @param {{timestamp: string}[]} edits
 * @return {{offset: number, share: number}|{reason: string}} The standard time offset from UTC
 *  in hours (-11 to 12) and the share of the edits made in the quiet hours; or the reason
 *  there is no guess: "few" (too few edits) or "unclear" (no clear quiet period)
 */
function guessTimezone( edits ) {
	var counts = hourCounts( edits ),
		total = edits.length,
		sums = counts.map( function ( c, start ) {
			var sum = 0,
				i;
			for ( i = 0; i < QUIET_HOURS; i++ ) {
				sum += counts[ ( start + i ) % 24 ];
			}
			return sum;
		} ),
		min = Math.min.apply( null, sums ),
		quietest = sums.map( function ( sum ) {
			return sum === min;
		} ),
		first = quietest.indexOf( true ),
		length = 0,
		best,
		second;
	if ( total < MIN_EDITS ) {
		return { reason: 'few' };
	}
	// Start of the run of equally quiet windows that contains the first one, even across midnight
	while ( quietest[ ( first + 23 ) % 24 ] && first !== ( first + 23 ) % 24 && length < 24 ) {
		first = ( first + 23 ) % 24;
		length++;
	}
	for ( length = 0; quietest[ ( first + length ) % 24 ] && length < 24; length++ ) {
		// Count the windows of the run
	}
	best = ( first + Math.floor( ( length - 1 ) / 2 ) ) % 24;
	second = Math.min.apply( null, sums.filter( function ( sum, start ) {
		return Math.min( ( start - best + 24 ) % 24, ( best - start + 24 ) % 24 ) >= QUIET_HOURS;
	} ) );
	if ( min / total > MAX_QUIET_SHARE || ( second - min ) / total < MIN_CONTRAST ) {
		return { reason: 'unclear' };
	}
	// UTC hour `best` is local midnight, so local time = UTC + offset
	return { offset: ( ( ( 11 - best ) % 24 ) + 24 ) % 24 - 11, share: min / total };
}

dk.guessTimezone = guessTimezone;
dk.timezoneRegions = regions;

} )();
