'use strict';

const wikimedia = require( 'eslint-config-wikimedia/flat' );

module.exports = [
	{ ignores: [ 'node_modules/**' ] },
	...wikimedia( 'client' ),
	{
		files: [ '**/*.js' ],
		languageOptions: {
			globals: {
				$: 'readonly',
				jQuery: 'readonly',
				L: 'readonly',
				d3: 'readonly'
			}
		},
		rules: {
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
