'use strict';

const wikimedia = require( 'eslint-config-wikimedia/flat' );

module.exports = [
	{ ignores: [ 'node_modules/**' ] },
	...wikimedia( 'common' ),
	{
		files: [ '**/*.js' ],
		languageOptions: {
			globals: {
				...require( 'globals' ).browser,
				$: 'readonly',
				jQuery: 'readonly',
				L: 'readonly',
				d3: 'readonly'
			}
		},
		settings: {
			jsdoc: { mode: 'typescript' }
		},
		rules: {
			'jsdoc/no-undefined-types': [ 'error', { definedTypes: [ 'JQuery' ] } ],
			indent: [
				'error',
				'tab',
				{
					MemberExpression: 'off',
					SwitchCase: 1,
					ignoredNodes: [ 'FunctionExpression > *', 'VariableDeclaration' ]
				}
			],
			'key-spacing': [ 'error', { mode: 'minimum' } ],
			'wrap-iife': 'off',
			'no-console': 'error'
		}
	},
	{
		files: [ 'Gruntfile.js', 'eslint.config.js' ],
		languageOptions: {
			globals: {
				module: 'readonly',
				require: 'readonly'
			}
		},
		rules: {
			'no-console': 'off'
		}
	}
];
