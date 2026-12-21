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

var dk = window.dewkin,
	util = dk.util,
	MediaWikiApi = dk.MediaWikiApi,
	DataGetter = dk.DataGetter,
	Localizer = dk.Localizer,
	groupByTag = dk.groupByTag,
	compareByTimestamp = dk.compareByTimestamp,
	groupByProgrammingLanguage = dk.groupByProgrammingLanguage,
	filterByEditSummary = dk.filterByEditSummary,
	filterByNamespace = dk.filterByNamespace,
	groupByNamespace = dk.groupByNamespace,
	groupByMonthAndNamespace = dk.groupByMonthAndNamespace,
	topEdited = dk.topEdited,
	filterByDateRange = dk.filterByDateRange,
	guessTimezone = dk.guessTimezone,
	timezoneRegions = dk.timezoneRegions,
	toPunchcard = dk.toPunchcard,
	longestStreak = dk.longestStreak;

/**
 * Main class for the inspector.
 *
 * @class
 *
 * @param {Object} config Configuration options
 * @param {string} config.globalApiUrl Address of the api.php endpoint exposing the sitematrix
 * @param {string} config.userLanguage Language code to get interface messages for
 * @param {JQuery} config.$form Form element to start the inspector
 * @param {JQuery} config.$user Input field for the inspected user's name
 * @param {JQuery} config.$project Input field for the wiki ID
 * @param {JQuery} config.$init Submit button triggering the inspector
 * @param {JQuery} config.$general Container for general information
 * @param {JQuery} config.$topEdited Container for the '(top) edited in namespace' list
 * @param {JQuery} config.$editSummary Element of the 'edit summary' tab
 * @param {JQuery} config.$tagsTable Table element for edit tags
 */
function Inspector( config ) {
	this.dataGetter = new DataGetter( {
		globalApi: new MediaWikiApi( config.globalApiUrl )
	} );
	this.localizer = new Localizer( config.userLanguage, this.dataGetter );
	this.$form = config.$form;
	this.$user = config.$user;
	this.$project = config.$project;
	this.$init = config.$init;
	this.$general = config.$general;
	this.$topEdited = config.$topEdited;
	this.$editSummary = config.$editSummary;
	this.$tagsTable = config.$tagsTable;
}

/**
 * Shorthand for this.localizer.i18n().
 *
 * @private
 * @return {string}
 */
Inspector.prototype.i18n = function () {
	return this.localizer.i18n.apply( this.localizer, arguments );
};

/**
 * Shortcut to get a localized message for use in HTML.
 *
 * @see Localizer#i18nHtml
 * @return {string} HTML
 */
Inspector.prototype.i18nHtml = function () {
	return this.localizer.i18nHtml.apply( this.localizer, arguments );
};

/**
 * Get a 'span' or 'strong' HTML element for a given sizediff.
 *
 * @param {number} sizediff
 * @return {string} HTML
 */
Inspector.prototype.sizediffIndicator = function ( sizediff ) {
	var className,
		sizedifftag = Math.abs( sizediff ) > 500 ? 'strong' : 'span';
	if ( sizediff === 0 ) {
		className = 'mw-plusminus-null';
	} else if ( sizediff > 0 ) {
		className = 'mw-plusminus-pos';
	} else {
		className = 'mw-plusminus-neg';
	}
	return '<' + sizedifftag + ' class="' + className + '">' +
		( sizediff > 0 ? '+' : '' ) + this.i18nHtml( 'size-bytes', sizediff ) +
		'</' + sizedifftag + '>';
};

/**
 * Try to get a user name and a project ID from the current location.
 *
 * @private
 */
Inspector.prototype.tryPermalink = function () {
	var path, inspData;
	path = window.location.pathname.split( '/' );
	if ( path.length === 2 ) {
		inspData = decodeURIComponent( path[ 1 ] ).split( '@' );
		if ( inspData.length === 2 ) {
			this.$user.val( inspData[ 0 ] );
			this.$project.val( inspData[ 1 ] );
			this.$form.submit();
		}
	}
};

/**
 * Suggest values for the user and project input fields, using their datalists.
 *
 * User names are looked up after a short pause in typing, and only from the second
 * character on, to avoid sending an API request for every keystroke.
 *
 * @private
 */
Inspector.prototype.registerSuggestions = function () {
	var timer,
		self = this,
		latest = 0,
		$userList = $( '#' + self.$user.attr( 'list' ) ),
		$projectList = $( '#' + self.$project.attr( 'list' ) ),
		/**
		 * Replace the options of a datalist.
		 *
		 * @param {JQuery} $list
		 * @param {string[]} values
		 */
		fill = function ( $list, values ) {
			$list.empty().append( values.map( function ( value ) {
				return $( '<option>' ).val( value );
			} ) );
		};

	fill( $projectList, Object.keys( self.sites ).sort() );

	self.$user.on( 'input', function () {
		var query = self.$user.val().trim();
		clearTimeout( timer );
		if ( query.length < 2 ) {
			fill( $userList, [] );
			return;
		}
		timer = setTimeout( function () {
			var func,
				request = ++latest,
				dbName = self.$project.val().trim();
			if ( dbName !== '' && self.sites[ dbName ] ) {
				self.dataGetter.localApi = new MediaWikiApi( self.sites[ dbName ] + '/w/api.php' );
				func = 'allUsers';
			} else {
				func = 'globalAllUsers';
			}
			self.dataGetter[ func ]( query ).done( function ( users ) {
				// Ignore responses that arrive after a newer request was sent
				if ( request === latest ) {
					fill( $userList, users.map( function ( user ) {
						return user.name;
					} ) );
				}
			} );
		}, 300 );
	} );
};

/**
 * Handle the 'submit' event on the form.
 *
 * @private
 * @param {JQuery.Event} event Submit event
 */
Inspector.prototype.onSubmit = function ( event ) {
	var project;
	event.preventDefault();
	project = this.$project.val();
	if ( !this.sites[ project ] ) {
		this.fail( 'unknown project' );
		return;
	}
	this.project = project;
	this.wikipath = this.sites[ project ] + '/wiki/';
	this.dataGetter.localApi = new MediaWikiApi( this.sites[ project ] + '/w/api.php' );
	this.dataGetter.user = this.user = this.$user.val().replace( /_/g, ' ' );

	// 'Permalink'
	if ( window.history.pushState && window.location.pathname === '/' ) {
		window.history.pushState(
			{},
			'',
			'/' + this.user.replace( / /g, '_' ) + '@' + project
		);
	}

	// The i18n messages are not loaded yet at this point
	this.$form.find( 'input' ).prop( 'disabled', true );
	this.$init.prop( 'disabled', true ).find( 'span' ).text( this.i18n( 'loading' ) );

	this.realStart();
};

/**
 * Tell the user that something went wrong and that the page must be reloaded.
 *
 * @private
 * @param {string} [msg] Message key; defaults to a generic failure
 */
Inspector.prototype.fail = function ( msg ) {
	var self = this;
	// The interface messages may not have been loaded yet
	this.localizer.loadCustomMessages( this.localizer.language ).always( function () {
		self.setStatus( self.i18n( msg || 'load failed' ), false );
	} );
};

/**
 * Get the localized name of a namespace, falling back to 'ns-' and its number.
 *
 * @private
 * @param {number} number The namespace id
 * @return {string} The namespace name
 */
Inspector.prototype.namespaceName = function ( number ) {
	return this.namespaces[ number ] ?
		util.namespaceName( this.namespaces[ number ], this.i18n( 'blanknamespace' ) ) :
		( 'ns-' + number );
};

/**
 * Generate the pie chart of edits by namespace.
 *
 * @private
 */
Inspector.prototype.generateNamespacesChart = function () {
	var inspector, contribsByNamespace, nsIdsSortedByNumberOfEdits,
		nsChartData, nsChart, width;

	inspector = this;
	contribsByNamespace = groupByNamespace( inspector.contribs, inspector.nsNumbers, true );
	nsIdsSortedByNumberOfEdits = Object.keys( contribsByNamespace ).sort( function ( a, b ) {
		return contribsByNamespace[ b ].length - contribsByNamespace[ a ].length;
	} );
	nsChartData = nsIdsSortedByNumberOfEdits.filter( function ( ns ) {
		// only namespaces with contributions
		return contribsByNamespace[ ns ].length > 0;
	} )
	.map( function ( ns ) {
		var nsName = inspector.namespaceName( ns );
		return {
			id: ns,
			name: nsName,
			value: contribsByNamespace[ ns ].length,
			label: nsName + inspector.i18n( 'colon-separator' ) +
				inspector.localizer.percent(
					contribsByNamespace[ ns ].length,
					inspector.contribs.length
				),
			color: util.colorFromNamespace( ns )
		};
	} );
	// The legend needs a row per namespace; the box below the chart has the width of the chart
	width = 480;
	$( '#ns-box' ).css( 'width', width );
	nsChart = window.charts.pie(
		'#ns-chart', 12, 12, width, Math.max( 240, nsChartData.length * 20 + 20 ), 110, nsChartData
	);
	nsChart.paths
	.on( 'click', function ( event, d ) {
		var te,
			self = d3.select( this );
		if ( self.classed( 'selected' ) ) {
			self
				.interrupt()
				.classed( 'selected', false )
				.attr( 'd', nsChart.arcOver );
			inspector.$topEdited.hide( 'fast' );
		} else {
			nsChart.g.selectAll( 'path' )
				.interrupt()
				.filter( function () {
					return this !== self;
				} )
				.classed( 'selected', false )
				.attr( 'd', nsChart.arc );
			self
				.classed( 'selected', true )
				.attr( 'd', nsChart.arcOver );
			te = topEdited( filterByNamespace( inspector.contribs, parseInt( d.data.id ) ) );
			inspector.$topEdited
			.empty()
			.append(
				$( '<h2>' )
				.text(
					inspector.i18n(
						te[ 1 ] ? 'top edited in ns' : 'edited in ns',
						Object.keys( te[ 0 ] ).length,
						d.data.name
					)
				)
			)
			.append(
				$( '<ul>' ).append(
					$.map( te[ 0 ], function ( v, k ) {
						return $( '<a>' )
							.text( k )
							.attr( 'href', util.pageUrl( inspector.wikipath, k ) )
							.appendTo( '<li>' + v + ' - </li>' )
							.parent();
					} )
				)
			).show( 'fast' );
		}
	} );
};

/**
 * For performance and technical reasons, the map is generated on demand.
 *
 * @private
 */
Inspector.prototype.registerMapTab = function () {
	var self = this;

	$( 'li>a[href="#map"]' )
	.one( 'shown.bs.tab', function () {
		$( '#map' ).append( self.i18n( 'loading' ) );
		self.lastPercent = undefined;
		self.dataGetter.geoData(
			filterByNamespace( self.contribs, [ 0, 6 ] ),
			function ( loaded, total ) {
				self.showProgress( 'loading geodata', loaded, total, 100 );
			}
		)
		.fail( function () {
			self.fail();
		} )
		.done( function ( geodata ) {
			var maxEdits, scale, map;
			self.setStatus( '', false );
			if ( geodata.length > 0 ) {
				$( '#map' ).empty()
				.append( $( '<p>' ).text( self.i18n( 'map desc' ) ) )
				.append( $( '<div>' ).attr( 'id', 'map-container' ).css( 'height', '400px' ) );

				maxEdits = geodata[ 0 ].numedits;
				scale = d3.scaleSqrt()
					.domain( [ 0, maxEdits ] )
					.range( [ 0, 20 ] );
				map = L.map( 'map-container' ).setView( [ 0, 0 ], 2 );
				new L.TileLayer(
					'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
					{
						minZoom: 2,
						maxZoom: 18,
						attribution: 'Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
					}
				)
				.addTo( map );
				geodata.forEach( function ( marker ) {
					var edits,
						sizediff = self.sizediffIndicator( marker.sizediff ),
						markerRadius = scale( marker.numedits );
					if ( marker.revid ) {
						edits = '<a href="' + util.escapeHtml( self.wikipath ) + '?diff=' + parseInt( marker.revid ) + '">' +
							self.i18nHtml( 'nchanges', '1' ) +
							'</a>';
					} else {
						edits = self.i18nHtml( 'nchanges', marker.numedits );
					}
					L.marker( marker.coords, {
						icon: L.icon( {
							iconUrl: 'https://commons.wikimedia.org/wiki/Special:Filepath/Location_dot_' +
								util.markerColors[
									Math.floor( Math.random() * util.markerColors.length )
								] +
								'.svg',
							iconSize: [ markerRadius, markerRadius ]
						} )
					} )
					.addTo( map )
					.bindPopup(
						'<strong><a href="' + util.escapeHtml( util.pageUrl( self.wikipath, marker.title ) ) + '">' +
						util.escapeHtml( marker.title ) +
						'</a></strong><br>' +
						self.i18nHtml( 'bytes with nchanges', sizediff, edits )
					);
				} );
			} else {
				$( '#map' ).empty().text( self.i18n( 'no geodata' ) );
			}
		} );
	} );
};

/**
 * Generate the months chart.
 *
 * @private
 */
Inspector.prototype.generateMonthsChart = function () {
	var contribsByMonthAndNamespace, nsIdsSortedByNumericValue,
		nsNames, nsColors, nsData;

	contribsByMonthAndNamespace = groupByMonthAndNamespace( this.contribs, this.nsNumbers );
	nsIdsSortedByNumericValue = Object.keys( this.namespaces ).sort( function ( a, b ) {
		return Number( a ) - Number( b );
	} );
	nsNames = nsIdsSortedByNumericValue.map( this.namespaceName.bind( this ) );
	nsColors = nsIdsSortedByNumericValue.map( util.colorFromNamespace.bind( util ) );
	nsData = [];
	$.each( contribsByMonthAndNamespace, function ( month, byNs ) {
		var p = [ month, [] ];
		$.each( byNs, function ( ns, c ) {
			p[ 1 ][ nsIdsSortedByNumericValue.indexOf( ns ) ] = c.length;
		} );
		nsData.push( p );
	} );
	window.charts.months( nsData, nsNames, nsColors );
};

/**
 * Show general information such as first edit, longest streak, etc.
 *
 * @private
 */
Inspector.prototype.showGeneral = function () {
	var self = this,
		info = this.userInfo,
		first = this.contribs[ 0 ],
		last = this.contribs[ this.contribs.length - 1 ],
		streak = longestStreak( this.contribs ),
		langs = groupByProgrammingLanguage( this.contribs ),
		html = '',
		/**
		 * Get a link to an address of the inspected wiki.
		 *
		 * @param {string} path Path relative to the page address
		 * @param {string} msg Message key of the text
		 * @return {string} HTML
		 */
		link = function ( path, msg ) {
			return '<a href="' + util.escapeHtml( self.wikipath + path ) + '">' + self.i18nHtml( msg ) + '</a>';
		},
		/**
		 * Format a date followed by how long ago it was.
		 *
		 * @param {string|Date} date
		 * @param {number} precision Number of units of the duration
		 * @return {string} HTML
		 */
		when = function ( date, precision ) {
			date = new Date( date );
			return util.escapeHtml( self.localizer.formatDate( date ) ) + self.i18nHtml( 'word-separator' ) +
				self.i18nHtml( 'parentheses',
					util.escapeHtml( self.localizer.dateDiff( date, new Date(), precision, true ) )
				);
		},
		/**
		 * Add a titled card with columns of label and value pairs; empty ones are left out.
		 *
		 * @param {string} heading Message key
		 * @param {string[][][]} columns For each column, pairs of label and value HTML; a
		 *  missing value skips the pair
		 * @param {number} split Width, in twelfths of a column, of the labels
		 */
		group = function ( heading, columns, split ) {
			var cols = columns.map( function ( rows ) {
				rows = rows.filter( function ( row ) {
					return row[ 1 ] !== undefined;
				} );
				return rows.length ? '<div class="col-sm-' + 12 / columns.length + '"><dl class="row mb-0">' +
					rows.map( function ( row ) {
						return '<dt class="col-sm-' + split + ' fw-normal">' + row[ 0 ] + '</dt>' +
							'<dd class="col-sm-' + ( 12 - split ) + ' mb-1">' + row[ 1 ] + '</dd>';
					} ).join( '' ) + '</dl></div>' : '';
			} ).join( '' );
			if ( cols ) {
				html += '<div class="card mb-3"><div class="card-header fw-semibold">' + self.i18nHtml( heading ) +
					'</div><div class="card-body row py-2">' + cols + '</div></div>';
			}
		},
		/**
		 * Format a number for HTML.
		 *
		 * @param {number} n
		 * @return {string}
		 */
		count = function ( n ) {
			return util.escapeHtml( n.toLocaleString() );
		};

	if ( 'blockid' in info ) {
		html += '<div class="alert alert-warning">' + this.i18nHtml( 'blocked',
			util.escapeHtml( info.blockedby ),
			util.escapeHtml( info.blockexpiry ),
			'<i>' + util.escapeHtml( info.blockreason ) + '</i>'
		) + '</div>';
	}
	group( 'group account', [ [
		[
			link( 'Special:Log/newusers?user=' + encodeURIComponent( this.user ), 'registration date' ),
			info.registration ? when( info.registration, 4 ) : undefined
		]
	] ], 5 );
	group( 'group contributions', [ [
		[ this.i18nHtml( 'live edits' ), count( this.contribs.length ) ],
		[
			this.i18nHtml( 'deleted edits' ),
			info.editcount === undefined ?
				undefined :
				count( info.editcount - this.contribs.length )
		],
		[
			this.i18nHtml( 'total edits' ),
			info.editcount === undefined ? undefined : '<strong>' + count( info.editcount ) + '</strong>'
		]
	], [
		[
			link( 'Special:Log/upload?user=' + encodeURIComponent( this.user ), 'uploads link' ),
			count( this.uploads.length )
		],
		[ this.i18nHtml( 'js edits' ), count( ( langs.js || [] ).length ) ],
		[ this.i18nHtml( 'css edits' ), count( ( langs.css || [] ).length ) ]
	] ], 8 );
	group( 'group activity', [ [
		[ link( '?diff=' + parseInt( first.revid ), 'first edit' ), when( first.timestamp, 4 ) ],
		[ link( '?diff=' + parseInt( last.revid ), 'most recent edit' ), when( last.timestamp, 5 ) ],
		[
			this.i18nHtml( 'longest streak' ),
			streak.length === 2 ?
				util.escapeHtml( streak.map( this.localizer.formatDate.bind( this.localizer ) ).join( ' - ' ) ) +
					this.i18nHtml( 'word-separator' ) +
					this.i18nHtml( 'parentheses', this.i18nHtml( 'days', ( streak[ 1 ] - streak[ 0 ] ) / 86400000 + 1 ) ) :
				undefined
		]
	] ], 5 );
	this.$general.append( html );
};

/**
 * @typedef {Object} RightsLogEvent
 * @property {number} logid
 * @property {{oldgroups: string[], newgroups: string[]}} params
 * @property {string} timestamp
 */

/**
 * Get a <li> element from a user groups change.
 *
 * @private
 * @param {RightsLogEvent} logevt The log event with params
 * @return {JQuery} The list item
 */
Inspector.prototype.mapRights = function ( logevt ) {
	var oldGroups = logevt.params.oldgroups,
		newGroups = logevt.params.newgroups,
		addedGroups = newGroups.filter( function ( el ) {
			return el !== '' && oldGroups.indexOf( el ) === -1;
		} ),
		removedGroups = oldGroups.filter( function ( el ) {
			return el !== '' && newGroups.indexOf( el ) === -1;
		} ),
		msg = [];
	if ( addedGroups.length > 0 ) {
		msg.push( this.i18nHtml( 'became', this.localizer.listToHtml( addedGroups.map(
			this.localizer.groupColor.bind( this.localizer )
		) ) ) );
	}
	if ( removedGroups.length > 0 ) {
		msg.push( this.i18nHtml( 'removed', this.localizer.listToHtml( removedGroups.map(
			this.localizer.groupColor.bind( this.localizer )
		) ) ) );
	}
	return $( '<li>' ).html(
		// Permalink requires commit 1b294bd3c538c874156d9f924200cbf659789dfb in MediaWiki core
		'<a href="' + util.escapeHtml( this.wikipath ) + 'Special:Redirect/logid/' + parseInt( logevt.logid ) + '">' +
		util.escapeHtml( this.localizer.formatDate( logevt.timestamp ) ) +
		'</a>' + this.i18nHtml( 'colon-separator' ) + this.localizer.listToHtml( msg )
	);
};

/**
 * Get an <h3> or a <ul> element for the rights tab.
 *
 * @private
 * @param {RightsLogEvent[]} rights Log events
 * @return {JQuery}
 */
Inspector.prototype.getRights = function ( rights ) {
	if ( rights.length === 0 ) {
		return $( '<h3>' ).text( this.i18n( 'no log entries' ) );
	}

	return $( '<ul>' )
		.append( rights.map( this.mapRights.bind( this ) ) );
};

/**
 * Show information about rights changes to the inspected user's account.
 *
 * @private
 * @param {RightsLogEvent[]} rights Log events
 */
Inspector.prototype.showRights = function ( rights ) {
	$( '#rights' ).append( this.getRights( rights ) );

	$( '<span>' )
	.addClass( 'badge rounded-pill text-bg-secondary' )
	.text( rights.length )
	.appendTo( 'li>a[href="#rights"]' );
};

/**
 * Get a <tr> element for the tags table.
 *
 * @private
 * @param {Object} tagsData Contributions grouped by tag
 * @param {string} tag The name of the tag
 * @return {JQuery} Table row
 */
Inspector.prototype.mapTag = function ( tagsData, tag ) {
	return $( '<tr>' )
		.append(
			$( '<td>' ).text( tag ),
			$( '<td>' ).text( this.localizer.percent(
				tagsData[ tag ].length,
				this.contribs.length
			) )
		);
};

/**
 * Generate the tag table.
 *
 * @private
 */
Inspector.prototype.showTags = function () {
	var tagsData = groupByTag( this.contribs ),
	sortedTagNames = Object.keys( tagsData ).sort( function ( a, b ) {
		return tagsData[ b ].length - tagsData[ a ].length;
	} );

	this.$tagsTable.find( 'tbody' )
	.append( sortedTagNames.map( this.mapTag.bind( this, tagsData ) ) );
};

/**
 * Show a message about the time zone the user probably lives in.
 *
 * @private
 * @param {{offset: number}|{reason: string}} guess Result of guessTimezone
 */
Inspector.prototype.showTimezoneGuess = function ( guess ) {
	var region = guess.reason ? null : timezoneRegions[ guess.offset ],
		$box = $( '#tz-guess' ).empty();
	if ( !region ) {
		$box.text( this.i18n( guess.reason === 'few' ? 'tz few' : 'tz unclear' ) );
		return;
	}
	$box.append(
		$( '<p>' ).addClass( 'mb-1' ).text( this.i18n(
			'tz guess',
			this.i18n( region[ 0 ] ),
			region[ 1 ].map( this.localizer.countryName.bind( this.localizer ) )
				.join( this.i18n( 'comma-separator' ) ),
			'UTC' + ( guess.offset < 0 ? '-' : '+' ) + Math.abs( guess.offset )
		) ),
		$( '<small>' ).addClass( 'text-body-secondary' ).text( this.i18n( 'tz basis' ) )
	);
};

/**
 * Draw the punchcard, with a date range to shorten the period it covers, and guess the time
 * zone from the edits in that period.
 *
 * @private
 */
Inspector.prototype.showPunchcard = function () {
	var self = this,
		$from = $( '#punchcard-from' ),
		$to = $( '#punchcard-to' ),
		first = this.contribs[ 0 ].timestamp.slice( 0, 10 ),
		last = this.contribs[ this.contribs.length - 1 ].timestamp.slice( 0, 10 ),
		chart = window.charts.punchcard(
			toPunchcard( this.contribs ),
			this.localizer.weekdays,
			function ( n ) {
				return self.i18n( 'nedits bold', n );
			}
		),
		/**
		 * Keep the range inside the period of the edits, and its ends in order.
		 *
		 * @param {JQuery} $changed The input that has just been changed
		 */
		refresh = function ( $changed ) {
			var edits;
			if ( !$from.val() || $from.val() < first ) {
				$from.val( first );
			}
			if ( !$to.val() || $to.val() > last ) {
				$to.val( last );
			}
			if ( $from.val() > $to.val() ) {
				( $changed.is( $from ) ? $to : $from ).val( $changed.val() );
			}
			edits = filterByDateRange( self.contribs, $from.val(), $to.val() );
			chart.update( toPunchcard( edits ) );
			self.showTimezoneGuess( guessTimezone( edits ) );
		};
	$from.add( $to ).attr( { min: first, max: last } ).on( 'change', function () {
		refresh( $( this ) );
	} );
	$( '#punchcard-reset' ).on( 'click', function () {
		$from.val( first );
		$to.val( last );
		refresh( $from );
	} );
	$( '#punchcard-range' ).on( 'submit', function ( event ) {
		event.preventDefault();
	} );
	$from.val( first );
	$to.val( last );
	refresh( $from );
};

/**
 * Get information about the use of edit summary by the inspected user.
 *
 * @private
 */
Inspector.prototype.showEditSummary = function () {
	this.$editSummary
	.append(
		$( '<p>' )
		.text(
			this.i18n(
				'edit summary percent',
				this.localizer.percent(
					filterByEditSummary( this.contribs ).length,
					this.contribs.length
				)
			)
		)
	);
};

/**
 * Start the inspection.
 *
 * @private
 */
Inspector.prototype.realStart = function () {
	var self = this,
		fail;
	/**
	 * Tell the user the server is busy and when the request will be retried.
	 *
	 * @param {number} seconds Delay before the retry
	 */
	MediaWikiApi.onRetry = function ( seconds ) {
		self.lastPercent = undefined;
		self.setStatus( self.i18n( 'rate limited', seconds ), true );
	};
	// Bound with an undefined message key, so that the failure reason is not mistaken for one
	fail = self.fail.bind( self, undefined );
	self.dataGetter.namespaces().fail( fail ).done( function ( namespaces ) {
		var toLoadMsgs;
		self.namespaces = namespaces;
		self.nsNumbers = $.map( self.namespaces, function ( e ) {
			return e.id;
		} );
		toLoadMsgs = self.localizer.getEssentialMessages();
		self.dataGetter.rightsLog().fail( fail ).done( function ( rights ) {
			rights.forEach( function ( logevt ) {
				var oldGroups = logevt.params.oldgroups,
					newGroups = logevt.params.newgroups;
				oldGroups.concat( newGroups ).forEach( function ( group ) {
					var msg = 'group-' + group + '-member';
					if ( toLoadMsgs.indexOf( msg ) === -1 ) {
						toLoadMsgs.push( msg );
					}
				} );
			} );
			self.localizer.loadMessages( toLoadMsgs ).fail( fail ).done( function () {
				self.translatePage();
				self.showRights( rights );
				// The i18n messages are only guaranteed to be loaded at this point
				self.setStatus( self.i18n( 'loading' ), true );
				self.dataGetter.contribs( self.onContribsProgress.bind( self ) )
				.fail( fail )
				.done( function ( userData ) {
					var info = userData.info;
					if ( !info || info.missing || info.invalid || userData.contribs.length === 0 ) {
						self.fail( 'no such user' );
						return;
					}
					self.setStatus( '', false );
					self.contribs = userData.contribs;
					self.contribs.sort( compareByTimestamp );
					self.userInfo = userData.info;

					self.showResults();
					self.generateNamespacesChart();

					/* Tags table */
					self.showTags();

					self.showPunchcard();
					self.registerMapTab();
					self.generateMonthsChart();
					self.dataGetter.uploads().fail( fail ).done( function ( uploads ) {
						self.uploads = uploads;
						self.showGeneral();
					} );
					self.showEditSummary();
				} );
			} );
		} );
	} );
};

/**
 * Switch from the landing form to the results.
 *
 * @private
 */
Inspector.prototype.showResults = function () {
	$( '#app-header' ).removeClass( 'landing' );
	$( '#landing' ).remove();
	$( '#subject' )
		.empty()
		.append(
			$( '<a>' )
				.attr( 'href', this.wikipath + 'User:' + encodeURIComponent( this.user ) )
				.text( this.user ),
			$( '<span>' ).addClass( 'text-body-secondary' ).text( ' @ ' + this.project )
		)
		.prop( 'hidden', false );
	$( '#results' ).prop( 'hidden', false );
};

/**
 * Show a message in the status bar, optionally with a Cancel button.
 *
 * @param {string} text Plain text; empty to clear
 * @param {boolean} cancellable Whether to show the Cancel button
 */
Inspector.prototype.setStatus = function ( text, cancellable ) {
	var $cancel = $( '#cancel-load' );
	$( '#status-text' ).text( text );
	if ( cancellable ) {
		$cancel.text( this.i18n( 'cancel' ) ).prop( 'hidden', false );
	} else {
		$cancel.prop( 'hidden', true );
	}
};

/**
 * Show progress in the status bar, in steps of 5%.
 *
 * The status is only updated when it would change; onRetry resets lastPercent so that the
 * progress message replaces a "server is busy" message once requests succeed again.
 *
 * @private
 * @param {string} msg Message key; $1 is the percentage
 * @param {number} loaded Items fetched so far
 * @param {number|undefined} total Total number of items, if known
 * @param {number} cap Highest percentage to report before loading finishes
 */
Inspector.prototype.showProgress = function ( msg, loaded, total, cap ) {
	var percent = total ? Math.min( cap, Math.floor( loaded * 100 / total / 5 ) * 5 ) : null;
	if ( percent !== this.lastPercent ) {
		this.lastPercent = percent;
		this.setStatus(
			percent === null ? this.i18n( 'loading' ) : this.i18n( msg, percent ),
			true
		);
	}
};

/**
 * Report progress while contributions are being fetched.
 *
 * The edit count includes deleted edits, which are not returned by the API, so
 * progress is capped at 95% until loading actually finishes.
 *
 * @private
 * @param {number} loaded Contributions fetched so far
 * @param {number|undefined} total Total edit count of the user
 */
Inspector.prototype.onContribsProgress = function ( loaded, total ) {
	this.showProgress( 'loading contribs', loaded, total, 95 );
};

/**
 * Called once the site matrix has loaded.
 *
 * @private
 * @param {Object} sites Map of project IDs to URLs
 */
Inspector.prototype.onSiteMatrix = function ( sites ) {
	this.sites = sites;
	this.registerSuggestions();
	this.$form.on( 'submit', this.onSubmit.bind( this ) );
	// Reloading the base page aborts all pending requests
	$( '#cancel-load' ).on( 'click', function () {
		window.location.assign( './' );
	} );
	this.tryPermalink();
};

/**
 * Fill the elements with a data-msg attribute with their localized messages.
 *
 * @private
 */
Inspector.prototype.translatePage = function () {
	var messages = this.localizer.messages;
	$( '[data-msg]' ).each( function () {
		$( this ).text( messages[ this.dataset.msg ] );
	} );
};

/**
 * Actually initialize the inspector.
 */
Inspector.prototype.start = function () {
	// Localize the form without waiting for the wiki messages
	this.localizer.loadCustomMessages( this.localizer.language )
	.done( this.translatePage.bind( this ) );
	this.dataGetter.siteMatrix()
	.fail( this.fail.bind( this, undefined ) )
	.done( this.onSiteMatrix.bind( this ) );
};

$( document ).ready( function () {
	new Inspector( {
		globalApiUrl: 'https://meta.wikimedia.org/w/api.php',
		userLanguage: navigator.language,
		$form: $( '#form' ),
		$user: $( '#u' ),
		$project: $( '#p' ),
		$init: $( '#init' ),
		$general: $( '#general' ),
		$topEdited: $( '#top-edited' ),
		$editSummary: $( '#edit-summary' ),
		$tagsTable: $( '#tags-table' )
	} )
	.start();
} );

} )();
